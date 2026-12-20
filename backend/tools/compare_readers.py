"""Run each document reader over the ten test invoices and compare them.

    uv run python -m tools.compare_readers
    uv run python -m tools.compare_readers --only clean-01-router-earbuds --runs 1   # a cheap trial

This calls the Claude and OpenAI APIs and costs money: every reader reads every document `--runs`
times (3 by default). For Claude, run `ant auth login` or put ANTHROPIC_API_KEY in backend/.env;
for OpenAI, put OPENAI_API_KEY there. Never paste a key on the command line. A reader with no
working key is listed in the report as not run. A busy or unreachable provider is asked again a
few times; an answer that breaks the form is not, and counts against the reader. The report goes
to reports/reader-comparison.md; the rule that picks the winner is in tools/reader_scoring.py.

A trial (--only, or fewer than 3 runs) names no winner and writes to .cache/ instead.

Prices come from eval/reader-prices.toml. Check them against the pages it names on the day.
"""

import argparse
import json
import shutil
import time
import tomllib
from collections import Counter
from collections.abc import Callable, Sequence
from dataclasses import dataclass
from datetime import UTC, datetime
from decimal import Decimal
from importlib import import_module
from itertools import product
from pathlib import Path
from typing import Any

from app.errors import InputError
from tools.reader_report import Exchange, NotRun, render
from tools.reader_scoring import Decision, Price, Run, Summary, decide, score

BACKEND = Path(__file__).parent.parent
DOCUMENTS = BACKEND / "eval" / "documents"
PRICES = BACKEND / "eval" / "reader-prices.toml"
REPORT = BACKEND / "reports" / "reader-comparison.md"
TRIAL_REPORT = BACKEND / ".cache" / "reader-comparison-trial.md"  # git ignores .cache/
FULL_RUNS = 3
# Seconds before each new try when a provider is busy or cannot be reached. The last one is long
# enough for a limit counted per minute.
WAITS = (5, 20, 60)
# A provider that gives no answer for this many documents in a row is not asked again.
GIVE_UP_AFTER = 2
IMAGE_DETAILS = ("original", "auto", "high")
# Each provider's mid-size model and its small one.
DEFAULT_READERS = (
    "claude:claude-sonnet-5-5",
    "claude:claude-haiku-5-5",
    "openai:gpt-6.2-sol",
    "openai:gpt-6-luna",
)
HOW_TO_SIGN_IN = {
    "claude": "Run `ant auth login`, or put ANTHROPIC_API_KEY in backend/.env.",
    "openai": "Put OPENAI_API_KEY in backend/.env.",
}
FREE = Price(Decimal(0), Decimal(0), "runs on our own machine", "no price")


@dataclass(frozen=True, slots=True)
class Case:
    """One test document and its right answers."""

    name: str
    content: bytes
    filename: str
    expected: dict[str, Any]


@dataclass(frozen=True, slots=True)
class Engine:
    """What this script needs from app.extract, so that tests can pass a fake."""

    extract: Callable[[bytes, str, Any], Any]
    make_reader: Callable[[str, str], Any]
    reader_error: type[Exception]  # a reader failed; its message is safe to show
    answer_error: type[Exception]  # the same, because the answer did not fit the schema
    connection_errors: tuple[type[Exception], ...]  # the SDKs' own, timeouts included


def load_engine(openai_detail: str) -> Engine:
    """The real readers, loaded only now so that scoring and its tests do not need them."""
    config = import_module("app.config")
    routes = import_module("app.extract.routes")
    schema = import_module("app.extract.schema")
    service = import_module("app.extract.service")

    def make_reader(provider: str, model: str) -> Any:
        # The API's own way to build a reader, so keys in backend/.env are found here too.
        chosen = {"reader": provider, f"{provider}_model": model}
        reader = routes.choose_reader(config.get_settings().model_copy(update=chosen))
        if provider == "openai":
            reader.detail = openai_detail
        return reader

    return Engine(
        service.extract,
        make_reader,
        schema.ReaderError,
        schema.AnswerError,
        tuple(import_module(sdk).APIConnectionError for sdk in ("anthropic", "openai")),
    )


def load_cases(folder: Path) -> list[Case]:
    cases = []
    for path in sorted((folder / "expected").glob("*.json")):
        expected = json.loads(path.read_text(encoding="utf-8"))
        document = folder / expected["file"]
        cases.append(Case(path.stem, document.read_bytes(), document.name, expected))
    if not cases:
        raise ValueError(f"no expected answers in {folder / 'expected'}")
    return cases


def load_prices(path: Path) -> tuple[dict[str, Price], Exchange]:
    raw = tomllib.loads(path.read_text(encoding="utf-8"))
    prices = {
        model: Price(
            input=Decimal(entry["input"]),
            output=Decimal(entry["output"]),
            url=entry["url"],
            checked=str(entry["checked"]),
            max_input_tokens=entry.get("max_input_tokens"),
        )
        for model, entry in raw["models"].items()
    }
    rate = raw["exchange"]
    return prices, Exchange(
        Decimal(rate["bdt_per_usd"]), rate["what"], rate["url"], str(rate["checked"])
    )


def parse_spec(spec: str) -> tuple[str, str]:
    """ "claude:claude-sonnet-5-5" as provider and model; "local" has no model to choose."""
    provider, _, model = spec.partition(":")
    if provider == "local" and not model:
        return "local", "local"
    if provider in ("claude", "openai") and model:
        return provider, model
    raise ValueError(f"{spec!r}: write claude:<model>, openai:<model> or local")


def read_once(
    engine: Engine, reader: Any, case: Case, price: Price | None, log: Callable[[str], None]
) -> Run:
    """One timed reading, tried again while the failure may pass. A failure is recorded."""
    retries: list[str] = []
    while True:
        start = time.perf_counter()
        try:
            extraction = engine.extract(case.content, case.filename, reader)
            seconds = time.perf_counter() - start
            break
        except engine.answer_error as error:
            seconds = time.perf_counter() - start
            # The answer is useless, but the call was billed all the same.
            usage = getattr(error, "usage", None)
            tokens_in, tokens_out = (usage.input_tokens, usage.output_tokens) if usage else (0, 0)
            return Run(
                case.name,
                seconds,
                failure="schema",
                error=str(error),
                retries=tuple(retries),
                input_tokens=tokens_in,
                output_tokens=tokens_out,
                cost_usd=price.cost(tokens_in, tokens_out) if price else None,
            )
        except Exception as error:
            seconds = time.perf_counter() - start
            # Any other error's message could hold part of a key, so only its name is kept.
            known = isinstance(error, (engine.reader_error, InputError))
            what = str(error) if known else type(error).__name__
            locked_out = _locked_out(error)
            if locked_out or not _may_pass(engine, error) or len(retries) == len(WAITS):
                return Run(
                    case.name,
                    seconds,
                    failure="no-answer",
                    error=what,
                    locked_out=locked_out,
                    retries=tuple(retries),
                )
        wait = WAITS[len(retries)]
        retries.append(what)
        log(f"{case.name}: {what} Trying again in {wait} s.")
        time.sleep(wait)
    parts = {"header", "lines", "issues"}  # not the page images
    usage = extraction.usage
    return Run(
        document=case.name,
        seconds=seconds,
        answer=extraction.model_dump(mode="json", by_alias=True, include=parts),
        input_tokens=usage.input_tokens,
        output_tokens=usage.output_tokens,
        cost_usd=price.cost(usage.input_tokens, usage.output_tokens) if price else None,
        retries=tuple(retries),
    )


def _may_pass(engine: Engine, error: Exception) -> bool:
    """A busy, broken or unreachable provider. A request it refuses would be refused again."""
    status = getattr(error.__cause__, "status_code", 0)
    return isinstance(error.__cause__, engine.connection_errors) or status == 429 or status >= 500


def _locked_out(error: Exception) -> bool:
    """No key, one the provider refuses, or no credit: no other document will fare better."""
    status = getattr(error.__cause__, "status_code", 0)
    no_credit = getattr(error.__cause__, "code", None) == "insufficient_quota"
    return status in (401, 402, 403) or no_credit or "is not set up" in str(error)


def read_all(
    engine: Engine,
    spec: str,
    cases: Sequence[Case],
    runs: int,
    price: Price | None,
    log: Callable[[str], None],
) -> list[Run]:
    """One reader's runs. Fewer than planned if it has no key or stops answering."""
    reader = engine.make_reader(*parse_spec(spec))
    done: list[Run] = []
    unanswered = 0
    for attempt, case in product(range(1, runs + 1), cases):
        run = read_once(engine, reader, case, price, log)
        done.append(run)
        if run.locked_out and len(done) == 1:
            break
        log(f"{spec}, run {attempt} of {runs}, {case.name}: {run.error or 'read'}")
        unanswered = unanswered + 1 if run.failure == "no-answer" else 0
        if unanswered == GIVE_UP_AFTER:
            log(f"{spec}: stopped, {unanswered} documents in a row had no answer")
            break
    return done


def compare(
    engine: Engine,
    specs: Sequence[str],
    cases: Sequence[Case],
    runs: int,
    prices: dict[str, Price],
    log: Callable[[str], None] = print,
) -> tuple[list[Summary], list[NotRun]]:
    """Every reader over every document, `runs` times."""
    expected = {case.name: case.expected for case in cases}
    summaries, not_run = [], []
    for spec in specs:
        provider, model = parse_spec(spec)
        price = FREE if provider == "local" else prices.get(model)
        if price is None:
            log(f"{spec}: no price in {PRICES.name}, so its cost will be unknown")
        done = read_all(engine, spec, cases, runs, price, log)
        if done[0].locked_out:
            reason = f"no working key, sign-in or credit. {HOW_TO_SIGN_IN.get(provider, '')}"
            not_run.append(NotRun(spec, reason))
            log(f"{spec}: not run: {reason}")
            continue
        answered = [run for run in done if run.failure != "no-answer"]
        scored = tuple(score(run.document, expected[run.document], run) for run in answered)
        planned = runs * len(cases)
        summaries.append(Summary(provider, model, scored, tuple(done), planned, price))
    return summaries, not_run


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument(
        "--readers",
        nargs="+",
        default=list(DEFAULT_READERS),
        metavar="READER",
        help="claude:<model>, openai:<model> or local (default: %(default)s)",
    )
    parser.add_argument("--runs", type=int, default=FULL_RUNS, help="times to read each document")
    parser.add_argument("--only", nargs="+", metavar="NAME", help="a trial on these documents only")
    parser.add_argument(
        "--openai-detail",
        choices=IMAGE_DETAILS,
        default=IMAGE_DETAILS[0],
        help="how large OpenAI sees the page images (default: %(default)s)",
    )
    parser.add_argument("--documents", type=Path, default=DOCUMENTS)
    parser.add_argument("--prices", type=Path, default=PRICES)
    parser.add_argument("--report", type=Path, help="where to write the report")
    args = parser.parse_args()
    if args.runs < 1:
        parser.error("--runs must be 1 or more")
    specs = list(dict.fromkeys(args.readers))
    for spec in specs:
        try:
            parse_spec(spec)
        except ValueError as error:
            parser.error(str(error))

    if shutil.which("tesseract") is None:
        parser.error("install Tesseract first: scans and photos need it, whichever reader is used")

    cases = load_cases(args.documents)
    if unknown := sorted(set(args.only or []) - {case.name for case in cases}):
        parser.error(f"no document named {', '.join(unknown)}")
    trial = bool(args.only) or args.runs < FULL_RUNS
    cases = [case for case in cases if not args.only or case.name in args.only]
    prices, exchange = load_prices(args.prices)
    engine = load_engine(args.openai_detail)
    summaries, not_run = compare(engine, specs, cases, args.runs, prices)
    if not summaries:
        raise SystemExit("No reader could be run, so no report was written.")
    if trial:
        why = f"This was a trial: a choice needs every document, read {FULL_RUNS} times or more."
        decision = Decision(None, why)
    else:
        decision = decide(summaries, exchange.bdt_per_usd, [item.reader for item in not_run])
    skipped = [spec for spec in DEFAULT_READERS if spec not in specs]
    not_run += [NotRun(spec, "left out of this run with --readers.") for spec in skipped]
    report = render(
        summaries,
        not_run,
        decision,
        exchange,
        runs=args.runs,
        documents=Counter(case.expected["kind"] for case in cases),
        image_detail=args.openai_detail,
        ran_at=datetime.now(UTC).strftime("%d %b %Y, %H:%M UTC"),
    )
    path = args.report or (TRIAL_REPORT if trial else REPORT)
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(report, encoding="utf-8")
    for summary in summaries:
        tokens_in = sum(run.input_tokens for run in summary.billed)
        tokens_out = sum(run.output_tokens for run in summary.billed)
        each = summary.cost_usd
        spent = "cost unknown"
        if each is not None:
            spent = f"about ${each * len(summary.answered):.4f} at the listed prices"
        print(f"{summary.model}: {tokens_in:,} tokens in, {tokens_out:,} out, {spent}")
    print(f"decision: {decision.winner or 'not decided'}. {decision.reason}")
    print(f"full report: {path}")


if __name__ == "__main__":
    main()
