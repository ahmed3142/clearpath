"""The comparison script, with fake readers: no key, no network, no app.extract."""

import json
import sys
from dataclasses import dataclass
from decimal import Decimal
from pathlib import Path
from types import SimpleNamespace
from typing import Any

import anthropic
import openai
import pytest

from app.config import Settings
from app.errors import InputError
from tools import compare_readers
from tools.compare_readers import (
    DEFAULT_READERS,
    DOCUMENTS,
    PRICES,
    Engine,
    compare,
    load_cases,
    load_engine,
    load_prices,
    main,
    parse_spec,
)
from tools.reader_report import cell
from tools.reader_scoring import decide

CASES = load_cases(DOCUMENTS)
CLAUDE, OPENAI = "claude:claude-sonnet-5-5", "openai:gpt-6.2-sol"


class ReaderError(Exception):
    pass


class AnswerError(ReaderError):
    pass


class Unreachable(Exception):
    """As the SDKs' APIConnectionError, which a timeout is too."""


@dataclass
class FakeReader:
    name: str
    model: str
    fault: Exception | None = None
    faulty_document: str | None = None  # only this one, or every one
    times: int = 10**6  # how often the fault happens before it passes
    calls: int = 0

    def answer(self, filename: str) -> dict[str, Any]:
        self.calls += 1
        if self.fault and self.times and self.faulty_document in (None, filename):
            self.times -= 1
            raise self.fault
        return next(case.expected for case in CASES if case.filename == filename)


@dataclass
class FakeExtraction:
    expected: dict[str, Any]

    @property
    def usage(self) -> Any:
        return SimpleNamespace(input_tokens=3000, output_tokens=1000)

    def model_dump(self, *, mode: str, by_alias: bool, include: set[str]) -> dict[str, Any]:
        assert (mode, by_alias, include) == ("json", True, {"header", "lines", "issues"})
        return {
            "header": {k: {"value": v} for k, v in self.expected["header"].items()},
            "lines": [
                {k: v if k == "lineNo" else {"value": v} for k, v in line.items()}
                for line in self.expected["lines"]
            ],
            "issues": [{"code": code, "field": None} for code in self.expected["expectedIssues"]],
        }


def engine(**faults: FakeReader) -> Engine:
    """Perfect readers, except the ones given by provider name."""
    return Engine(
        extract=lambda content, filename, reader: FakeExtraction(reader.answer(filename)),
        make_reader=lambda provider, model: faults.get(provider, FakeReader(provider, model)),
        reader_error=ReaderError,
        answer_error=AnswerError,
        connection_errors=(Unreachable,),
    )


def refused(status: int, code: str | None = None) -> ReaderError:
    error = ReaderError(f"The provider refused the request (HTTP {status}).")
    error.__cause__ = _StatusError(status, code)
    return error


def timed_out() -> ReaderError:
    error = ReaderError("Claude did not answer in time.")
    error.__cause__ = Unreachable()
    return error


class _StatusError(Exception):
    def __init__(self, status_code: int, code: str | None) -> None:
        super().__init__("Incorrect API key provided: sk-secret")
        self.status_code = status_code
        self.code = code


@pytest.fixture(autouse=True)
def waits(monkeypatch) -> list[float]:
    """The waits the script asked for, without waiting."""
    asked: list[float] = []
    monkeypatch.setattr("time.sleep", asked.append)
    return asked


def run(fake: Engine, specs: list[str], runs: int = 1) -> tuple[list, list, list[str]]:
    log: list[str] = []
    prices, _ = load_prices(PRICES)
    summaries, not_run = compare(fake, specs, CASES, runs, prices, log.append)
    return summaries, not_run, log


def test_the_ten_documents_load():
    assert len(CASES) == 10


def test_a_folder_with_no_answers_stops_the_run(tmp_path: Path):
    with pytest.raises(ValueError, match="no expected answers"):
        load_cases(tmp_path)


def test_the_price_file_covers_the_default_readers_with_official_pages():
    prices, exchange = load_prices(PRICES)
    for spec in DEFAULT_READERS:
        price = prices[parse_spec(spec)[1]]
        assert price.url.startswith(("https://platform.claude.com/", "https://developers.openai."))
        assert price.checked
    assert exchange.bdt_per_usd > 100


@pytest.mark.parametrize("spec", ["claude", "openai:", "gemini:x", "local:x", ""])
def test_a_reader_must_be_named_properly(spec: str):
    with pytest.raises(ValueError, match="write claude"):
        parse_spec(spec)


def test_perfect_readers_over_every_document_and_run():
    summaries, not_run, log = run(engine(), [CLAUDE, "local"], runs=3)
    assert not_run == []
    assert len(log) == 60
    claude, local = summaries
    assert claude.accuracy() == local.accuracy() == 100
    assert claude.total("bad_sums_flagged") == claude.total("bad_sums") == 12
    assert claude.silent == {}
    assert claude.cost_usd == Decimal("0.016")
    assert local.cost_usd == 0


def test_an_answer_that_breaks_the_form_counts_against_the_reader(waits):
    reader = FakeReader("claude", "m", AnswerError("It did not fit the form."), CASES[3].filename)
    [summary], _, _ = run(engine(claude=reader), [CLAUDE])
    assert summary.broken == {"It did not fit the form.": 1}
    assert summary.accuracy() == 90
    assert reader.calls == 10  # not asked again
    assert waits == []


def test_an_answer_that_breaks_the_form_is_still_paid_for(waits):
    fault = AnswerError("It did not fit the form.")
    fault.usage = SimpleNamespace(input_tokens=3000, output_tokens=1000)
    reader = FakeReader("claude", "m", fault, CASES[3].filename)
    [summary], _, _ = run(engine(claude=reader), [CLAUDE])
    [broken] = [r for r in summary.runs if r.failure == "schema"]
    assert (broken.input_tokens, broken.output_tokens) == (3000, 1000)
    assert summary.cost_usd == Decimal("0.016") * 10 / 9


@pytest.mark.parametrize("fault", [refused(429), refused(500), refused(529), timed_out()])
def test_a_passing_failure_is_tried_again_and_costs_no_accuracy(fault: ReaderError, waits):
    reader = FakeReader("claude", "m", fault, CASES[1].filename, times=2)
    summaries, _, log = run(engine(claude=reader), [CLAUDE, OPENAI])
    assert summaries[0].accuracy() == 100
    assert summaries[0].retries == {str(fault): 2}
    assert summaries[0].complete
    assert waits == [5, 20]
    assert any("Trying again in 5 s" in line for line in log)
    assert "incomplete" not in decide(summaries, Decimal(120)).reason


def test_a_failure_that_does_not_pass_leaves_the_comparison_incomplete(waits):
    reader = FakeReader("claude", "m", refused(529), CASES[1].filename)
    summaries, _, _ = run(engine(claude=reader), [CLAUDE, OPENAI])
    assert waits == [5, 20, 60]
    assert len(summaries[0].runs) == 10
    assert not summaries[0].complete
    assert decide(summaries, Decimal(120)).winner is None


@pytest.mark.parametrize(
    ("fault", "shown"),
    [
        (refused(400), "HTTP 400"),
        (InputError("The page is too dark."), "too dark"),
        (RuntimeError("key sk-secret"), "RuntimeError"),
    ],
)
def test_other_failures_are_neither_tried_again_nor_scored(fault: Exception, shown: str, waits):
    reader = FakeReader("claude", "m", fault, CASES[3].filename)
    [summary], _, log = run(engine(claude=reader), [CLAUDE])
    assert waits == []
    [(message, count)] = summary.no_answer.items()
    assert shown in message and count == 1
    assert len(summary.scored) == 9
    assert summary.accuracy() == 100
    assert "sk-secret" not in str(summary) + str(log)


def test_a_reader_is_stopped_after_two_documents_with_no_answer():
    reader = FakeReader("claude", "m", refused(400))
    [summary], _, log = run(engine(claude=reader), [CLAUDE], runs=3)
    assert reader.calls == 2
    assert (len(summary.runs), summary.planned, summary.accuracy()) == (2, 30, None)
    assert "stopped" in log[-1]


@pytest.mark.parametrize(
    "fault",
    [
        refused(401),
        refused(403),
        refused(429, "insufficient_quota"),
        ReaderError("OpenAI is not set up on this server."),
    ],
)
def test_a_reader_with_no_working_key_is_not_run(fault: ReaderError, waits):
    reader = FakeReader("openai", "m", fault)
    summaries, [not_run], log = run(engine(openai=reader), [OPENAI, CLAUDE], runs=3)
    assert [s.reader for s in summaries] == ["claude"]
    assert not_run.reader == OPENAI
    assert "OPENAI_API_KEY in backend/.env" in not_run.reason
    assert sum(OPENAI in line for line in log) == 1
    assert waits == []
    assert "sk-secret" not in str(not_run) + str(log)


def test_a_key_that_stops_working_midway_leaves_the_reader_incomplete():
    reader = FakeReader("openai", "m", refused(401), CASES[5].filename)
    [summary], not_run, _ = run(engine(openai=reader), [OPENAI])
    assert not_run == []
    assert summary.no_answer.total() == 1


def test_a_model_with_no_price_is_scored_with_its_cost_unknown():
    [summary], _, log = run(engine(), ["openai:gpt-99"])
    assert summary.accuracy() == 100
    assert summary.cost_usd is None
    assert "no price" in log[0]


def test_load_engine_builds_readers_the_way_the_api_does(monkeypatch):
    chosen: list[Settings] = []

    def choose(settings: Settings) -> SimpleNamespace:
        chosen.append(settings)
        return SimpleNamespace()

    modules = {
        "app.extract": SimpleNamespace(),
        "app.extract.routes": SimpleNamespace(choose_reader=choose),
        "app.extract.schema": SimpleNamespace(ReaderError=ReaderError, AnswerError=AnswerError),
        "app.extract.service": SimpleNamespace(extract="extract"),
    }
    for name, module in modules.items():
        monkeypatch.setitem(sys.modules, name, module)
    made = load_engine("high")
    assert not hasattr(made.make_reader("claude", "claude-haiku-5-5"), "detail")
    assert made.make_reader("openai", "gpt-6-luna").detail == "high"
    assert (made.extract, made.answer_error) == ("extract", AnswerError)
    assert (chosen[0].reader, chosen[0].claude_model) == ("claude", "claude-haiku-5-5")
    assert issubclass(anthropic.APITimeoutError, made.connection_errors)
    assert issubclass(openai.APITimeoutError, made.connection_errors)


@pytest.fixture
def cli(monkeypatch, tmp_path: Path):
    """Runs main() with a fake engine; returns the report's text, or None if none was written."""
    report = tmp_path / "reports" / "comparison.md"
    monkeypatch.setattr("shutil.which", lambda _: "/usr/bin/tesseract")

    def call(fake: Engine, *arguments: str) -> str | None:
        monkeypatch.setattr(compare_readers, "load_engine", lambda detail: fake)
        monkeypatch.setattr(sys, "argv", ["compare_readers", "--report", str(report), *arguments])
        main()
        return report.read_text(encoding="utf-8")

    call.report = report
    return call


def test_the_report_says_what_was_run_and_what_was_decided(cli, capsys):
    text = cli(engine(), "--readers", CLAUDE, OPENAI)
    assert "10 documents (4 clean, 3 scan, 3 photo), 3 runs of each per reader" in text
    assert "- claude:claude-haiku-5-5: left out of this run" in text
    assert "| Fields right, photo | 100.0% (meets the 85% target) |" in text
    assert "| Bad totals flagged (target: all) | 12 of 12 |" in text
    assert "https://developers.openai.com/api/docs/pricing" in text
    assert "124.70" in text and "2026-12-17" in text
    assert "`original`" in text
    assert "Not decided" not in text
    assert "decision: " in capsys.readouterr().out


def test_the_spend_of_a_long_run_is_the_sum_of_its_calls(cli, capsys):
    # 300,000 tokens in all: past the size where one request costs more, but no request is.
    cli(engine(), "--readers", *DEFAULT_READERS, "openai:gpt-99", "--runs", "10")
    out = capsys.readouterr().out
    assert out.count("300,000 tokens in, 100,000 out, about $") == len(DEFAULT_READERS)
    assert "gpt-99: 300,000 tokens in, 100,000 out, cost unknown" in out


def test_the_report_lists_mistakes_and_missing_keys(cli):
    class Wrong(FakeReader):
        def answer(self, filename: str) -> dict[str, Any]:
            expected = json.loads(json.dumps(super().answer(filename)))
            expected["header"]["fobTotalUsd"] = 1
            expected["header"]["number"] = "<b>|x"
            return expected

    broken = engine(claude=Wrong("claude", "m"), openai=FakeReader("openai", "m", refused(401)))
    text = cli(broken, "--readers", CLAUDE, OPENAI)
    assert "**Not decided.**" in text
    assert f"- {OPENAI}: no working key, sign-in or credit" in text
    assert "fobTotalUsd is 44425, read as 1" in text
    assert "<b>" not in text
    assert "sk-secret" not in text


def test_the_report_of_an_incomplete_comparison_names_no_winner(cli):
    reader = FakeReader("claude", "m", refused(529), CASES[1].filename)
    text = cli(engine(claude=reader), "--readers", CLAUDE, OPENAI)
    assert "**Not decided.** The comparison is incomplete" in text
    assert f"{CASES[1].name}: The provider refused the request (HTTP 529). (x3)" in text
    assert "| Calls tried again |" in text


@pytest.mark.parametrize(
    ("trial", "tokens"),
    [
        (["--runs", "1"], "30,000 tokens in, 10,000 out, about $0.1600"),
        (["--only", "clean-01-router-earbuds"], "9,000 tokens in, 3,000 out, about $0.0480"),
    ],
)
def test_a_trial_run_decides_nothing_and_leaves_the_real_report_alone(
    trial: list[str], tokens: str, monkeypatch, tmp_path, capsys
):
    real, scratch = tmp_path / "real.md", tmp_path / "trial.md"
    monkeypatch.setattr("shutil.which", lambda _: "/usr/bin/tesseract")
    monkeypatch.setattr(compare_readers, "REPORT", real)
    monkeypatch.setattr(compare_readers, "TRIAL_REPORT", scratch)
    monkeypatch.setattr(compare_readers, "load_engine", lambda detail: engine())
    monkeypatch.setattr(sys, "argv", ["compare_readers", *trial])
    main()
    assert not real.exists()
    assert "This was a trial" in scratch.read_text(encoding="utf-8")
    assert tokens in capsys.readouterr().out


def test_no_report_when_no_reader_could_run(cli):
    nobody = engine(claude=FakeReader("claude", "m", ReaderError("Claude is not set up.")))
    with pytest.raises(SystemExit, match="no report was written"):
        cli(nobody, "--readers", CLAUDE)
    assert not cli.report.exists()


@pytest.mark.parametrize(
    ("arguments", "message"),
    [
        (["--runs", "0"], "1 or more"),
        (["--readers", "gemini:x"], "write claude"),
        (["--only", "clean-99"], "no document named clean-99"),
    ],
)
def test_bad_arguments(cli, capsys, arguments: list[str], message: str):
    with pytest.raises(SystemExit):
        cli(engine(), *arguments)
    assert message in capsys.readouterr().err


def test_tesseract_is_needed_before_any_money_is_spent(cli, capsys, monkeypatch):
    monkeypatch.setattr("shutil.which", lambda _: None)
    with pytest.raises(SystemExit):
        cli(engine())
    assert "install Tesseract" in capsys.readouterr().err


def test_cell_keeps_text_inside_its_cell():
    assert cell("a|b\n<i>") == r"a\|b \<i\>"
