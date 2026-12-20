"""Writes the reader comparison as Markdown. Every figure comes from tools.reader_scoring."""

from collections import Counter
from collections.abc import Sequence
from dataclasses import dataclass
from decimal import Decimal

from tools.reader_scoring import KINDS, TARGETS, Decision, Summary, percent


@dataclass(frozen=True, slots=True)
class Exchange:
    bdt_per_usd: Decimal
    what: str
    url: str
    checked: str


@dataclass(frozen=True, slots=True)
class NotRun:
    reader: str
    reason: str


def cell(value: object) -> str:
    """Text that cannot break out of a table cell or act as Markdown."""
    text = " ".join(str(value).split())
    for mark in "\\`*_[]<>|":
        text = text.replace(mark, f"\\{mark}")
    return text


def table(head: Sequence[str], rows: Sequence[Sequence[object]]) -> list[str]:
    return [
        "| " + " | ".join(head) + " |",
        "|" + "---|" * len(head),
        *("| " + " | ".join(cell(value) for value in row) + " |" for row in rows),
        "",
    ]


def pct(value: Decimal | None) -> str:
    return "none" if value is None else f"{value:.1f}%"


def against_target(summary: Summary, kind: str) -> str:
    value, goal = summary.accuracy(kind), TARGETS.get(kind)
    if value is None or goal is None:
        return pct(value)
    return f"{pct(value)} ({'meets' if value >= goal else 'misses'} the {goal}% target)"


def tally(counts: Counter[str]) -> str:
    """Each entry with how often it happened."""
    return "; ".join(f"{what} (x{count})" for what, count in sorted(counts.items())) or "none"


def money(usd: Decimal | None, exchange: Exchange) -> str:
    return "not known" if usd is None else f"${usd:.4f} (BDT {usd * exchange.bdt_per_usd:.2f})"


def seconds(value: float | None) -> str:
    return "none" if value is None else f"{value:.1f} s"


def reader_section(summary: Summary, exchange: Exchange) -> list[str]:
    billed = len(summary.billed)
    tokens_in = sum(run.input_tokens for run in summary.billed)
    tokens_out = sum(run.output_tokens for run in summary.billed)
    rows: list[tuple[str, str]] = [
        ("Runs scored", f"{len(summary.scored)} of {summary.planned}"),
        ("Fields right, all documents", pct(summary.accuracy())),
        *((f"Fields right, {kind}", against_target(summary, kind)) for kind in KINDS),
        (
            "Fields right, counted together",
            f"{summary.total('fields_right')} of {summary.total('fields')}",
        ),
        (
            "Lines right in every field",
            f"{summary.total('lines_right')} of {summary.total('lines')} "
            f"({pct(percent(summary.total('lines_right'), summary.total('lines')))})",
        ),
        ("Lines read that are not on the invoice", str(summary.total("extra_lines"))),
        (
            "Bad totals flagged (target: all)",
            f"{summary.total('bad_sums_flagged')} of {summary.total('bad_sums')}",
        ),
        ("Good totals flagged as bad", tally(summary.false_flags)),
        ("Wrong totals with no warning", tally(summary.silent)),
        ("Answers that broke the schema, were cut off or refused", tally(summary.broken)),
        ("No answer, so not scored", tally(summary.no_answer)),
        ("Calls tried again", tally(summary.retries)),
        (
            f"Input and output tokens, {billed} billed runs",
            f"{tokens_in:,} in, {tokens_out:,} out",
        ),
        ("Cost per usable answer, broken ones paid for too", money(summary.cost_usd, exchange)),
        ("Time per document, median", seconds(summary.median_seconds)),
        ("Time per document, slowest", seconds(summary.slowest_seconds)),
    ]
    lines = [f"## {cell(summary.reader)}: {cell(summary.model)}", "", *table(("", "Result"), rows)]
    if summary.mistakes:
        in_order = sorted(summary.mistakes.items(), key=lambda item: item[0][0])
        lines += [
            "<details><summary>Every field read wrong</summary>",
            "",
            *table(
                ("Document", "Field", "Expected", "Read", "Runs"),
                [(*mistake, count) for mistake, count in in_order],
            ),
            "</details>",
            "",
        ]
    return lines


def render(
    summaries: Sequence[Summary],
    not_run: Sequence[NotRun],
    decision: Decision,
    exchange: Exchange,
    *,
    runs: int,
    documents: Counter[str],
    image_detail: str,
    ran_at: str,
) -> str:
    made_of = ", ".join(f"{documents[kind]} {kind}" for kind in KINDS)
    lines = [
        "# Reader comparison",
        "",
        f"Written by `tools/compare_readers.py` on {ran_at}. {documents.total()} documents "
        f"({made_of}), {runs} run{'s' if runs != 1 else ''} of each per reader.",
        "",
        "The documents are made up. `eval/documents/README.md` says how they were made, and "
        "whether the scans and photos are simulated or real.",
        "",
        "## Decision",
        "",
        f"**{cell(decision.winner) if decision.winner else 'Not decided'}.** "
        f"{cell(decision.reason)}",
        "",
        "The rule: the most fields right wins. Within 2 points, the cheaper reader wins; at the "
        "same cost, the faster one. A reader that gets a total wrong, or misses a total that does "
        "not add up, without a warning loses whatever its score. If a reader gave no answer for "
        "some document, the comparison is incomplete and has no winner.",
        "",
        "## Readers not run",
        "",
        *([f"- {cell(item.reader)}: {cell(item.reason)}" for item in not_run] or ["None."]),
        "",
        "## Side by side",
        "",
        *table(
            ("Reader", "Clean", "Scan", "Photo", "All", "Bad totals", "Cost", "Median"),
            [
                (
                    s.model,
                    *(pct(s.accuracy(kind)) for kind in (*KINDS, None)),
                    f"{s.total('bad_sums_flagged')} of {s.total('bad_sums')}",
                    money(s.cost_usd, exchange),
                    seconds(s.median_seconds),
                )
                for s in summaries
            ],
        ),
    ]
    for summary in summaries:
        lines += reader_section(summary, exchange)
    priced = [(s.model, s.price) for s in summaries if s.price is not None and s.reader != "local"]
    lines += [
        "## Prices used",
        "",
        *table(
            ("Model", "Input, $ per 1M", "Output, $ per 1M", "Page", "Checked"),
            [(model, p.input, p.output, p.url, p.checked) for model, p in priced],
        ),
        f"USD 1 = BDT {exchange.bdt_per_usd}: {cell(exchange.what)} (<{exchange.url}>, checked "
        f"{exchange.checked}).",
        "",
        "## How it is scored",
        "",
        "- Each document counts the same: its share of fields right, then the mean over the "
        "documents. One long invoice does not decide.",
        "- A field counts when the invoice prints it or the reader gave a value. Leaving an empty "
        "field empty earns nothing; inventing a value is a mistake.",
        "- Numbers are compared as decimals, dates in ISO form, text with spaces trimmed. Case "
        "matters only in the invoice number and the descriptions.",
        "- Lines are matched by line number. An answer that broke the schema, was cut off or was "
        "refused has every printed field wrong, and its bad totals count as not flagged.",
        "- A call that met a busy or unreachable provider was tried again, up to 3 times. A run "
        "that still had no answer is listed above and not scored. The app does not try again.",
        "- Time covers the whole reading: opening the file, the reader, and our checks. Waits and "
        "earlier tries are not in it.",
        "- Cost is the tokens the API reported times the standard price. No prompt caching is "
        "used: Claude caches only when asked, and our OpenAI call switches it off. So there are no "
        "cache discounts, and no charges for writing to a cache. An answer that broke the form "
        "was billed too: its cost is added in, then divided by the usable answers. A call with "
        "no answer at all reports no tokens, so it costs nothing here.",
        f"- OpenAI was sent the page images with detail `{image_detail}`. Claude has no such "
        "setting.",
        "",
    ]
    return "\n".join(lines)
