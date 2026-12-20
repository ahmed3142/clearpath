"""Scores what a reader read against the right answers, and picks a reader by the stated rule.

Nothing here reads a file, calls an API or looks at the clock.

A field counts when the invoice prints it or the reader gave a value for it. A blank left blank
earns nothing, so a reader cannot score by leaving fields empty, and inventing a value is a
mistake. Numbers are compared as decimals and dates in ISO form. Spaces are trimmed, and curly
quotes and long dashes count as plain ones. Upper and lower case matter only in the invoice number
and the descriptions.

Each document counts the same, however many lines it has. An answer that broke the form has read
every printed field wrong. A run with no answer at all (the provider was down, say) tells nothing
about the model: it is not scored, and the comparison is then incomplete and picks no winner.
"""

import re
import unicodedata
from collections import Counter, defaultdict
from collections.abc import Iterable, Sequence
from dataclasses import dataclass
from decimal import Decimal, InvalidOperation
from statistics import median
from typing import Any, Literal

KINDS = ("clean", "scan", "photo")
TOTALS = ("fobTotalUsd", "freightUsd", "insuranceUsd", "cifTotalUsd")
HEADER_FIELDS = ("number", "date", "incoterm", "namedPlace", "currency", *TOTALS)
LINE_FIELDS = (
    "rawText",
    "quantity",
    "unit",
    "unitPriceUsd",
    "lineValueUsd",
    "countryOfOrigin",
    "netKg",
    "grossKg",
    "cartons",
    "cartonNos",
)
NUMBERS = {*TOTALS, "quantity", "unitPriceUsd", "lineValueUsd", "netKg", "grossKg", "cartons"}
CASE_MATTERS = {"number", "rawText"}
# The checks that say a total on the page does not add up, and the totals each one puts in doubt.
SUM_CHECKS = {"line-sum": (), "fob-sum": ("fobTotalUsd",), "cif-sum": TOTALS}

# Gate 2 targets, in percent of fields right.
TARGETS = {"clean": Decimal(95), "photo": Decimal(85)}
# Readers this close to the most accurate one, in points, are judged on cost.
CLOSE_POINTS = Decimal(2)
# Costs are compared to the paisa; readers that cost the same are judged on speed.
PAISA = Decimal("0.01")

# "schema": the reader answered, but broke the form. "no-answer": nothing to score.
Failure = Literal["schema", "no-answer"]


@dataclass(frozen=True, slots=True)
class Price:
    """US dollars per million tokens, from the provider's own page."""

    input: Decimal
    output: Decimal
    url: str
    checked: str
    max_input_tokens: int | None = None

    def cost(self, input_tokens: int, output_tokens: int) -> Decimal | None:
        """None when a longer, dearer price tier applies."""
        if self.max_input_tokens is not None and input_tokens > self.max_input_tokens:
            return None
        return (self.input * input_tokens + self.output * output_tokens) / 1_000_000


@dataclass(frozen=True, slots=True)
class Run:
    """One reader's go at one document. `answer` is the /v1/extract data, or None if it failed."""

    document: str
    seconds: float  # of the last try only
    answer: dict[str, Any] | None = None
    failure: Failure | None = None
    error: str | None = None  # safe to publish: never a key or the document's text
    locked_out: bool = False  # it failed because there is no working key
    retries: tuple[str, ...] = ()  # the passing failures before this result
    input_tokens: int = 0
    output_tokens: int = 0
    cost_usd: Decimal | None = None


@dataclass(frozen=True, slots=True)
class Mistake:
    document: str
    field: str  # "fobTotalUsd", or "line 3 quantity"
    expected: Any
    read: Any


@dataclass(frozen=True, slots=True)
class Scored:
    """How one run did."""

    document: str
    kind: str
    fields_right: int
    fields: int
    lines_right: int
    lines: int
    extra_lines: int
    bad_sums: int
    bad_sums_flagged: int
    false_flags: tuple[str, ...]
    silent: tuple[str, ...]  # totals that were wrong, or did not add up, with no warning
    mistakes: tuple[Mistake, ...]


@dataclass(frozen=True, slots=True)
class Summary:
    """One reader over every document and run. `scored` leaves out runs with no answer."""

    reader: str
    model: str
    scored: tuple[Scored, ...]
    runs: tuple[Run, ...]
    planned: int
    price: Price | None = None

    def accuracy(self, kind: str | None = None) -> Decimal | None:
        """Percent of fields right: the mean over the documents, of one kind or all."""
        shares: dict[str, list[Decimal]] = defaultdict(list)
        for row in self.scored:
            if kind in (None, row.kind):
                shares[row.document].append(Decimal(100 * row.fields_right) / row.fields)
        means = [sum(values) / len(values) for values in shares.values()]
        return sum(means, Decimal(0)) / len(means) if means else None

    def total(self, name: str) -> int:
        return sum(getattr(row, name) for row in self.scored)

    @property
    def answered(self) -> list[Run]:
        return [run for run in self.runs if run.answer is not None]

    @property
    def complete(self) -> bool:
        return len(self.scored) == self.planned

    @property
    def broken(self) -> Counter[str]:
        return Counter(run.error or "" for run in self.runs if run.failure == "schema")

    @property
    def no_answer(self) -> Counter[str]:
        return Counter(f"{r.document}: {r.error}" for r in self.runs if r.failure == "no-answer")

    @property
    def retries(self) -> Counter[str]:
        return Counter(error for run in self.runs for error in run.retries)

    @property
    def billed(self) -> list[Run]:
        """The runs the provider charged for: those it answered, usable or not."""
        return [run for run in self.runs if run.answer is not None or run.failure == "schema"]

    @property
    def cost_usd(self) -> Decimal | None:
        """What one usable answer costs: every billed run, over the runs that answered.

        An answer that broke the form was paid for too, so a reader that breaks it often costs
        more per usable answer. None if any billed run has no known cost.
        """
        costs = [run.cost_usd for run in self.billed]
        if not self.answered or None in costs:
            return None
        return sum(costs, Decimal(0)) / len(self.answered)

    @property
    def _seconds(self) -> list[float]:
        return [run.seconds for run in self.runs if run.failure != "no-answer"]

    @property
    def median_seconds(self) -> float | None:
        return median(self._seconds) if self._seconds else None

    @property
    def slowest_seconds(self) -> float | None:
        return max(self._seconds, default=None)

    @property
    def silent(self) -> Counter[str]:
        return Counter(f"{row.document}: {what}" for row in self.scored for what in row.silent)

    @property
    def false_flags(self) -> Counter[str]:
        return Counter(f"{row.document}: {code}" for row in self.scored for code in row.false_flags)

    @property
    def mistakes(self) -> Counter[tuple[str, str, str, str]]:
        return Counter(
            (m.document, m.field, show(m.expected), show(m.read))
            for row in self.scored
            for m in row.mistakes
        )


@dataclass(frozen=True, slots=True)
class Decision:
    winner: str | None
    reason: str


def percent(right: int, of: int) -> Decimal | None:
    return Decimal(100 * right) / of if of else None


def show(value: Any) -> str:
    return "blank" if value is None else str(value)


def normal(field: str, value: Any) -> Any:
    """A value in the form it is compared in."""
    if value is None:
        return None
    if field in NUMBERS:
        try:
            return Decimal(str(value).replace(",", "").strip())
        except InvalidOperation:
            return str(value)
    text = unicodedata.normalize("NFKC", str(value))
    text = re.sub("[‐‑‒–—−]", "-", text)  # noqa: RUF001
    text = re.sub("[‘’′]", "'", text)  # noqa: RUF001
    text = re.sub("[“”″]", '"', text)
    text = " ".join(text.split())
    if field == "cartonNos":
        text = text.replace(" ", "")
    return (text if field in CASE_MATTERS else text.casefold()) or None


def _compare(
    document: str, label: str, names: Iterable[str], expected: dict[str, Any], read: dict[str, Any]
) -> tuple[int, list[Mistake]]:
    """How many fields count, and the ones that are wrong."""
    count, mistakes = 0, []
    for name in names:
        want, got = normal(name, expected.get(name)), normal(name, read.get(name))
        if want is None and got is None:
            continue
        count += 1
        if want != got:
            mistakes.append(Mistake(document, label + name, expected.get(name), read.get(name)))
    return count, mistakes


def _values(fields: dict[str, Any]) -> dict[str, Any]:
    """{"quantity": {"value": 5, "source": ...}, ...} as {"quantity": 5, ...}."""
    return {k: v.get("value") if isinstance(v, dict) else v for k, v in fields.items()}


def score(name: str, expected: dict[str, Any], run: Run) -> Scored:
    """Grade one run against expected/<name>.json."""
    answer = run.answer or {"header": {}, "lines": [], "issues": []}
    header = _values(answer["header"])
    count, mistakes = _compare(name, "", HEADER_FIELDS, expected["header"], header)
    wrong_totals = [m for m in mistakes if m.field in TOTALS]

    read_lines: dict[int, dict[str, Any]] = {}
    spare = []
    for line in map(_values, answer["lines"]):
        if line["lineNo"] in read_lines:
            spare.append(line)
        else:
            read_lines[line["lineNo"]] = line
    lines_right = 0
    for line in expected["lines"]:
        number = line["lineNo"]
        read = read_lines.pop(number, {})
        fields, wrong = _compare(name, f"line {number} ", LINE_FIELDS, line, read)
        count += fields
        mistakes += wrong
        lines_right += not wrong
    spare += read_lines.values()
    for line in spare:  # lines the invoice does not have: every value in them is invented
        fields, wrong = _compare(name, f"extra line {line['lineNo']} ", LINE_FIELDS, {}, line)
        count += fields
        mistakes += wrong

    issues = answer["issues"]
    raised = {issue["code"] for issue in issues if issue["code"] in SUM_CHECKS}
    due = set(expected["expectedIssues"]) & set(SUM_CHECKS)
    doubted = {total for code in raised for total in SUM_CHECKS[code]}
    # A total left blank with a warning is in doubt too. Any other warning on it is not enough: a
    # reader that "corrects" a total gets value-not-on-page, and must not escape the rule.
    doubted |= {
        (issue.get("field") or "").rsplit(".", 1)[-1]
        for issue in issues
        if issue["code"] == "missing-field"
    }
    silent = []
    if run.answer is not None:
        silent += [
            f"{m.field} is {show(m.expected)}, read as {show(m.read)}"
            for m in wrong_totals
            if m.field not in doubted
        ]
        # A total the reader left blank with a warning cannot be added up, but is not silent.
        missed = sorted(due - raised)
        silent += [f"{code} not flagged" for code in missed if not doubted & {*SUM_CHECKS[code]}]
    return Scored(
        document=name,
        kind=expected["kind"],
        fields_right=count - len(mistakes),
        fields=count,
        lines_right=lines_right,
        lines=len(expected["lines"]),
        extra_lines=len(spare),
        bad_sums=len(due),
        bad_sums_flagged=len(due & raised),
        false_flags=tuple(sorted(raised - due)),
        silent=tuple(silent),
        mistakes=tuple(mistakes),
    )


def decide(
    summaries: Sequence[Summary], bdt_per_usd: Decimal, not_run: Sequence[str] = ()
) -> Decision:
    """Accuracy first; within 2 points, cost; at the same cost, speed. A silent wrong total loses.

    The choice is between providers, so it is made only when both Claude and OpenAI were run. The
    local reader is the offline backup: it is scored, but it cannot be chosen here. `not_run` names
    the readers that were asked for and could not start.
    """
    entrants = [s for s in summaries if s.reader != "local"]
    providers = {s.reader for s in entrants}
    if len(providers) < 2:
        ran = ", ".join(sorted(providers)) or "no API reader"
        return Decision(None, f"Both Claude and OpenAI must be run to choose. Ran: {ran}.")
    gaps = [f"{s.model} ({len(s.scored)} of {s.planned} runs)" for s in entrants if not s.complete]
    gaps += [f"{name} (not run)" for name in not_run if name != "local"]
    if gaps:
        why = f"The comparison is incomplete: {', '.join(gaps)}. Run it again."
        return Decision(None, why)
    out = [s.model for s in entrants if s.silent]
    left = [s for s in entrants if not s.silent and s.answered]
    lost = f" Out for a wrong total without a warning: {', '.join(out)}." if out else ""
    if not left:
        return Decision(None, f"No reader can be chosen.{lost}")

    def accuracy(summary: Summary) -> Decimal:
        return summary.accuracy() or Decimal(0)

    best = max(left, key=accuracy)
    close = [s for s in left if accuracy(best) - accuracy(s) <= CLOSE_POINTS]
    if len(left) == 1:
        why = f"The only reader left, with {accuracy(best):.1f}% of fields right."
        return Decision(best.model, why + lost)
    if len(close) == 1:
        why = f"{accuracy(best):.1f}% of fields right, more than 2 points ahead of the rest."
        return Decision(best.model, why + lost)
    names = ", ".join(f"{s.model} ({accuracy(s):.1f}%)" for s in close)
    start = f"Within 2 points on accuracy: {names}."
    costs: dict[str, Decimal] = {}
    for summary in close:
        if summary.cost_usd is None:
            return Decision(None, f"{start} The cost of {summary.model} is not known.{lost}")
        costs[summary.model] = (summary.cost_usd * bdt_per_usd).quantize(PAISA)
    lowest = min(costs.values())
    cheapest = [s for s in close if costs[s.model] == lowest]
    winner = min(cheapest, key=lambda s: s.median_seconds or 0)
    why = f"{start} {winner.model} costs least, BDT {lowest} a document"
    if len(cheapest) > 1:
        why += f"; others cost the same, and it is the fastest ({winner.median_seconds:.1f} s)"
    return Decision(winner.model, f"{why}.{lost}")
