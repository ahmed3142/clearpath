from copy import deepcopy
from dataclasses import replace
from decimal import Decimal
from typing import Any

import pytest

from tools.reader_scoring import Price, Run, Summary, decide, normal, score

EXPECTED: dict[str, Any] = {
    "kind": "clean",
    "file": "one.pdf",
    "header": {
        "number": "INV-1",
        "date": "2026-11-05",
        "incoterm": "FOB",
        "namedPlace": None,
        "currency": "USD",
        "fobTotalUsd": 1250.5,
        "freightUsd": None,
        "insuranceUsd": None,
        "cifTotalUsd": None,
    },
    "lines": [
        {"lineNo": 1, "rawText": "Mug, white", "quantity": 100, "unit": "PCS"},
        {"lineNo": 2, "rawText": "Tea set", "quantity": 5, "unit": "SET"},
    ],
    "expectedIssues": [],
}
FIELDS = 5 + 3 + 3  # printed in the header and on each line


def right_answer() -> dict[str, Any]:
    """The /v1/extract shape, with every value as expected."""

    def fields(values: dict[str, Any]) -> dict[str, Any]:
        return {k: v if k == "lineNo" else {"value": v, "source": None} for k, v in values.items()}

    return deepcopy(
        {
            "header": fields(EXPECTED["header"]),
            "lines": [fields(line) for line in EXPECTED["lines"]],
            "issues": [],
        }
    )


def graded(answer: dict[str, Any] | None, expected: dict[str, Any] = EXPECTED, **run: Any):
    return score("one", expected, Run("one", 1.0, answer, **run))


def test_a_perfect_reading():
    result = graded(right_answer())
    assert (result.fields_right, result.fields) == (FIELDS, FIELDS)
    assert (result.lines_right, result.lines, result.extra_lines) == (2, 2, 0)
    assert result.mistakes == result.silent == result.false_flags == ()


@pytest.mark.parametrize(
    ("field", "one", "other"),
    [
        ("fobTotalUsd", 1234.5, "1,234.50"),
        ("quantity", 100, Decimal("100.00")),
        ("date", "2026-11-05", " 2026-11-05 "),
        ("rawText", "Tea  set,\n6 cups", "Tea set, 6 cups"),
        ("rawText", "Men’s socks 10–12", "Men's socks 10-12"),  # noqa: RUF001
        ("unit", "PCS", "pcs"),
        ("cartonNos", "1 - 60", "1-60"),
        ("namedPlace", "", None),
    ],
)
def test_the_same_value_written_two_ways(field: str, one: Any, other: Any):
    assert normal(field, one) == normal(field, other)


@pytest.mark.parametrize(
    ("field", "one", "other"),
    [
        ("number", "inv-1", "INV-1"),
        ("rawText", "LED BULB", "LED bulb"),
        ("quantity", "about 100", 100),
        ("date", "2026-05-11", "2026-11-05"),
    ],
)
def test_values_that_are_not_the_same(field: str, one: Any, other: Any):
    assert normal(field, one) != normal(field, other)


def test_empty_fields_earn_nothing_and_invented_ones_cost():
    answer = right_answer()
    answer["header"]["namedPlace"]["value"] = "Chattogram"
    result = graded(answer)
    assert (result.fields_right, result.fields) == (FIELDS, FIELDS + 1)


def test_lines_are_matched_by_number_not_by_order():
    answer = right_answer()
    answer["lines"].reverse()
    assert graded(answer).lines_right == 2


def test_missing_extra_and_repeated_lines():
    answer = right_answer()
    answer["lines"][1]["lineNo"] = 3
    answer["lines"].append(answer["lines"][0])
    result = graded(answer)
    assert (result.lines_right, result.extra_lines) == (1, 2)
    assert result.fields == FIELDS + 6
    assert result.fields_right == FIELDS - 3


def test_one_wrong_field_makes_the_line_wrong():
    answer = right_answer()
    answer["lines"][0]["quantity"]["value"] = 10
    result = graded(answer)
    assert (result.lines_right, result.fields_right) == (1, FIELDS - 1)
    [mistake] = result.mistakes
    assert (mistake.field, mistake.expected, mistake.read) == ("line 1 quantity", 100, 10)


def test_a_failed_run_has_every_printed_field_wrong_but_is_not_silent():
    result = graded(None, {**EXPECTED, "expectedIssues": ["fob-sum"]}, failure="schema")
    assert (result.fields_right, result.fields, result.lines_right) == (0, FIELDS, 0)
    assert (result.bad_sums, result.bad_sums_flagged) == (1, 0)
    assert result.silent == ()


def test_a_wrong_total_with_no_warning_is_silent():
    answer = right_answer()
    answer["header"]["fobTotalUsd"]["value"] = 1205.5
    assert graded(answer).silent == ("fobTotalUsd is 1250.5, read as 1205.5",)


@pytest.mark.parametrize(
    "issue",
    [
        {"code": "fob-sum", "field": None},
        {"code": "cif-sum"},
        {"code": "missing-field", "field": "header.fobTotalUsd"},
    ],
)
def test_a_wrong_total_with_a_warning_is_not_silent(issue: dict[str, Any]):
    answer = right_answer()
    answer["header"]["fobTotalUsd"]["value"] = 1205.5
    answer["issues"] = [issue]
    assert graded(answer).silent == ()


def test_a_total_not_found_on_the_page_is_still_silent():
    # A reader that "corrects" a printed total gets value-not-on-page, which names the total.
    # That is not a warning that the total is wrong, so it must not excuse it.
    answer = right_answer()
    answer["header"]["fobTotalUsd"]["value"] = 1205.5
    answer["issues"] = [
        {"code": "value-not-on-page", "field": "fobTotalUsd"},
        {"code": "wrong-column", "field": "header.fobTotalUsd"},
    ]
    assert graded(answer).silent == ("fobTotalUsd is 1250.5, read as 1205.5",)


def test_a_warning_about_something_else_does_not_excuse_a_wrong_total():
    answer = right_answer()
    answer["header"]["cifTotalUsd"]["value"] = 1
    answer["issues"] = [{"code": "line-sum", "field": "lineValueUsd"}]
    result = graded(answer)
    assert result.silent == ("cifTotalUsd is blank, read as 1",)
    assert result.false_flags == ("line-sum",)


def test_bad_totals_flagged_and_missed():
    bad = {**EXPECTED, "expectedIssues": ["fob-sum", "line-sum"]}
    answer = right_answer()
    answer["issues"] = [{"code": "fob-sum"}, {"code": "missing-field", "field": "date"}]
    result = graded(answer, bad)
    assert (result.bad_sums, result.bad_sums_flagged) == (2, 1)
    assert result.false_flags == ()
    assert result.silent == ("line-sum not flagged",)


def test_a_bad_total_left_blank_with_a_warning_is_missed_but_not_silent():
    answer = right_answer()
    answer["header"]["fobTotalUsd"]["value"] = None
    answer["issues"] = [{"code": "missing-field", "field": "fobTotalUsd"}]
    result = graded(answer, {**EXPECTED, "expectedIssues": ["fob-sum"]})
    assert (result.bad_sums, result.bad_sums_flagged) == (1, 0)
    assert result.silent == ()


def test_cost_is_per_million_tokens_and_unknown_in_a_dearer_tier():
    price = Price(Decimal(2), Decimal(10), "https://example.com", "2026-12-17", 1000)
    assert price.cost(1000, 500) == Decimal("0.007")
    assert price.cost(1001, 500) is None


def summary(
    reader: str,
    model: str,
    wrong: int = 0,
    cost: str | None = "0.01",
    seconds: float = 5,
    silent: bool = False,
    unanswered: int = 0,
) -> Summary:
    """A reader over ten runs with `wrong` mistakes in 110 fields."""
    runs, scored = [], []
    for number in range(10):
        if number < unanswered:
            runs.append(Run("one", 60, failure="no-answer", error="HTTP 529"))
            continue
        answer = right_answer()
        if number < wrong:
            answer["lines"][0]["unit"]["value"] = "KG"
        if silent and number == 9:
            answer["header"]["fobTotalUsd"]["value"] = 1
        run = Run("one", seconds, answer, cost_usd=Decimal(cost) if cost else None)
        runs.append(run)
        scored.append(score("one", EXPECTED, run))
    return Summary(reader, model, tuple(scored), tuple(runs), planned=10)


RATE = Decimal("124.70")


def test_summary_figures():
    one = summary("claude", "a", wrong=2)
    assert round(one.accuracy(), 6) == round(Decimal(100 * 108) / 110, 6)
    assert (one.total("fields_right"), one.total("fields")) == (108, 110)
    assert one.accuracy("clean") == one.accuracy()
    assert one.accuracy("photo") is None
    assert one.cost_usd == Decimal("0.01")
    assert (one.median_seconds, one.slowest_seconds) == (5, 5)
    assert one.mistakes == {("one", "line 1 unit", "PCS", "KG"): 2}
    assert summary("claude", "a", cost=None).cost_usd is None


def test_accuracy_decides_when_the_gap_is_wide():
    decision = decide(
        [summary("claude", "a", cost="1"), summary("openai", "b", wrong=3, cost="0.01")], RATE
    )
    assert decision.winner == "a"
    assert "more than 2 points" in decision.reason


def test_cost_decides_within_two_points():
    decision = decide(
        [summary("claude", "a", cost="1"), summary("openai", "b", wrong=2, cost="0.01")], RATE
    )
    assert decision.winner == "b"
    assert "BDT 1.25" in decision.reason


def test_speed_decides_at_the_same_cost():
    decision = decide([summary("claude", "a"), summary("openai", "b", seconds=3)], RATE)
    assert decision.winner == "b"
    assert "fastest" in decision.reason


def test_a_silent_wrong_total_loses_whatever_the_score():
    decision = decide([summary("claude", "a", silent=True), summary("openai", "b", wrong=10)], RATE)
    assert decision.winner == "b"
    assert "Out for a wrong total without a warning: a." in decision.reason


@pytest.mark.parametrize(
    ("summaries", "reason"),
    [
        ([summary("claude", "a"), summary("claude", "b")], "Both Claude and OpenAI"),
        ([summary("claude", "a"), summary("local", "local")], "Both Claude and OpenAI"),
        ([summary("local", "local")], "no API reader"),
        (
            [summary("claude", "a", silent=True), summary("openai", "b", silent=True)],
            "No reader can be chosen",
        ),
        ([summary("claude", "a"), summary("openai", "b", cost=None)], "cost of b is not known"),
    ],
)
def test_no_decision(summaries: list[Summary], reason: str):
    decision = decide(summaries, RATE)
    assert decision.winner is None
    assert reason in decision.reason


def test_each_document_counts_the_same_however_long_it_is():
    long = {**EXPECTED, "lines": [{**EXPECTED["lines"][0], "lineNo": n} for n in range(1, 41)]}
    short_run, long_run = Run("short", 1, right_answer()), Run("long", 1, failure="schema")
    one = Summary(
        "claude",
        "a",
        (score("short", EXPECTED, short_run), score("long", long, long_run)),
        (short_run, long_run),
        planned=2,
    )
    assert one.accuracy() == 50


def test_a_run_with_no_answer_is_not_scored_and_stops_a_decision():
    broken = summary("claude", "a", unanswered=1)
    assert broken.accuracy() == 100
    assert broken.median_seconds == 5
    assert broken.no_answer == {"one: HTTP 529": 1}
    decision = decide([broken, summary("openai", "b", wrong=10)], RATE)
    assert decision.winner is None
    assert "incomplete" in decision.reason
    assert "a (9 of 10 runs)" in decision.reason


def test_a_reader_that_was_stopped_early_is_incomplete():
    stopped = replace(summary("openai", "b"), planned=30)
    assert "b (10 of 30 runs)" in decide([summary("claude", "a"), stopped], RATE).reason


def test_a_chosen_reader_that_could_not_run_stops_a_decision():
    both = [summary("claude", "a"), summary("openai", "b")]
    decision = decide(both, RATE, not_run=["openai:c"])
    assert decision.winner is None
    assert "openai:c (not run)" in decision.reason


def test_the_backup_reader_does_not_hold_up_a_decision():
    both = [summary("claude", "a", cost="0.005"), summary("openai", "b")]
    assert decide([*both, summary("local", "local", unanswered=3)], RATE).winner == "a"


def test_an_answer_that_broke_the_form_is_paid_for_by_the_usable_ones():
    one = summary("claude", "a")
    broken = Run("one", 5, failure="schema", error="did not fit", cost_usd=Decimal("0.01"))
    lost = Run("one", 5, failure="no-answer", error="unreachable")
    with_broken = replace(one, runs=(*one.runs[:9], broken, lost))
    assert len(with_broken.billed) == 10
    assert with_broken.cost_usd == Decimal("0.10") / 9
    unpriced = replace(broken, cost_usd=None)
    assert replace(with_broken, runs=(*one.runs[:9], unpriced)).cost_usd is None


def test_a_reader_with_no_answer_at_all_has_no_figures():
    nothing = summary("claude", "a", unanswered=10)
    assert nothing.accuracy() is nothing.median_seconds is nothing.slowest_seconds is None
    assert nothing.cost_usd is None


def test_a_reader_whose_answers_all_broke_the_form_cannot_win():
    run = Run("one", 60, failure="schema", error="did not fit")
    failed = Summary("claude", "a", (score("one", EXPECTED, run),), (run,), planned=1)
    assert failed.cost_usd is None
    assert decide([failed, summary("openai", "b", wrong=10)], RATE).winner == "b"
