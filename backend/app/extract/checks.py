"""Checks a reading against the page and against its own sums. It flags; it never corrects.

Tolerances, in the invoice's currency:
- a line may differ from quantity x unit price by 0.01, for rounding to the cent;
- the FOB total may differ from the sum of the lines by 0.005 a line (at least 0.01), because
  each printed line value may itself have been rounded by up to half a cent;
- CIF may differ from FOB + freight + insurance by 0.01.
Nothing wider: a unit price printed with too few decimals is flagged too, and the person decides.
"""

from collections import Counter
from collections.abc import Container, Iterator
from dataclasses import dataclass
from decimal import Decimal
from typing import Literal

from app.boe.text import amount
from app.extract.locate import Places
from app.extract.schema import RawHeader, RawInvoice, RawLine

CENT = Decimal("0.01")
HALF_CENT = Decimal("0.005")

LABELS = {
    "number": "invoice number",
    "date": "invoice date",
    "incoterm": "Incoterm",
    "named_place": "named place",
    "currency": "currency",
    "fob_total_usd": "FOB total",
    "freight_usd": "freight",
    "insurance_usd": "insurance",
    "cif_total_usd": "CIF total",
    "raw_text": "description",
    "quantity": "quantity",
    "unit": "unit",
    "unit_price_usd": "unit price",
    "line_value_usd": "line value",
    "country_of_origin": "country of origin",
    "net_kg": "net weight",
    "gross_kg": "gross weight",
    "cartons": "carton count",
    "carton_nos": "carton numbers",
}
# Without these the tax or the Bill of Entry cannot be worked out.
NEEDED_IN_HEADER = {
    "number": "warning",
    "date": "warning",
    "incoterm": "warning",
    "currency": "error",
    "fob_total_usd": "error",
}
NEEDED_IN_LINE = {
    "raw_text": "error",
    "quantity": "error",
    "unit": "warning",
    "unit_price_usd": "warning",
    "line_value_usd": "error",
}
# Terms whose price includes the freight, and for the last two the insurance.
PAID_BY_SELLER = {
    "CFR": ("freight_usd",),
    "CPT": ("freight_usd",),
    "CIF": ("freight_usd", "insurance_usd"),
    "CIP": ("freight_usd", "insurance_usd"),
}
# Not on every invoice. But when some lines have one, a line without it was likely misread.
SHARED_BY_LINES = ("country_of_origin", "net_kg", "gross_kg", "cartons", "carton_nos")

Severity = Literal["error", "warning"]


@dataclass(frozen=True, slots=True)
class Issue:
    code: str
    severity: Severity
    message: str
    line_no: int | None = None
    field: str | None = None


def check(invoice: RawInvoice, places: Places) -> list[Issue]:
    """Every problem found, errors first, otherwise in the order of the document."""
    issues = [
        *_currency(invoice.header),
        *_unread(invoice),
        *_missing(invoice),
        *_not_on_page(invoice, places),
        *_wrong_column(invoice, places),
        *_weights(invoice.lines),
        *_line_sums(invoice.lines),
        *_fob_sum(invoice),
        *_cif_sum(invoice.header),
        *_duplicates(invoice.lines),
    ]
    return sorted(issues, key=lambda issue: issue.severity != "error")


def _currency(header: RawHeader) -> Iterator[Issue]:
    if header.currency is not None and header.currency.upper() != "USD":
        yield Issue(
            "currency-not-usd",
            "error",
            f"The invoice is in {header.currency}, not USD. Its amounts are shown as printed.",
            field="currency",
        )


def _unread(invoice: RawInvoice) -> Iterator[Issue]:
    for odd in invoice.unread:
        needed = NEEDED_IN_HEADER if odd.line_no is None else NEEDED_IN_LINE
        kind = "a clear date" if odd.field == "date" else "a plain number"
        message = (
            f"{_the(odd.field, odd.line_no)} was read as something that is not {kind}, so it was "
            "left blank. Fill it in from the document."
        )
        severity = needed.get(odd.field, "warning")
        yield Issue("missing-field", severity, message, odd.line_no, odd.field)


def _missing(invoice: RawInvoice) -> Iterator[Issue]:
    header = invoice.header
    said = {(odd.line_no, odd.field) for odd in invoice.unread}
    for field, severity in NEEDED_IN_HEADER.items():
        if getattr(header, field) is None and (None, field) not in said:
            yield _missing_issue(field, severity)
    yield from _missing_costs(header, said)
    if not invoice.lines:
        yield Issue("no-lines", "error", "No line items were read from this document.")
    shared = [f for f in SHARED_BY_LINES if any(getattr(line, f) for line in invoice.lines)]
    needed = NEEDED_IN_LINE | dict.fromkeys(shared, "warning")
    for line in invoice.lines:
        for field, severity in needed.items():
            if getattr(line, field) is None and (line.line_no, field) not in said:
                yield _missing_issue(field, severity, line=line)


def _missing_costs(header: RawHeader, said: Container[tuple[None, str]]) -> Iterator[Issue]:
    """Freight and insurance, where the invoice's total or its term says there are some."""
    included = PAID_BY_SELLER.get(header.incoterm or "", ())
    for field in ("freight_usd", "insurance_usd"):
        if getattr(header, field) is not None or (None, field) in said:
            continue
        # A CIF total can only be checked when what was added to FOB is printed too.
        if header.cif_total_usd is not None:
            yield _missing_issue(field, "warning", " The CIF total could not be checked.")
        elif field in included:
            yield _missing_issue(field, "warning", f" A {header.incoterm} price includes it.")


def _missing_issue(
    field: str, severity: Severity, more: str = "", line: RawLine | None = None
) -> Issue:
    line_no = line.line_no if line else None
    message = f"{_the(field, line_no)} was not read. Check the document.{more}"
    return Issue("missing-field", severity, message, line_no, field)


def _the(field: str, line_no: int | None) -> str:
    """ "The invoice date", or "Line 2: the quantity"."""
    return f"The {LABELS[field]}" if line_no is None else f"Line {line_no}: the {LABELS[field]}"


def _not_on_page(invoice: RawInvoice, places: Places) -> Iterator[Issue]:
    parts = [(invoice.header, places.header, None)]
    parts += [(line, p, line.line_no) for line, p in zip(invoice.lines, places.lines, strict=True)]
    for part, found, line_no in parts:
        for field in LABELS:
            if getattr(part, field, None) is None or field in found:
                continue
            message = f"{_the(field, line_no)} was read but not found on the page. Check it by eye."
            yield Issue("value-not-on-page", "warning", message, line_no, field)


def _wrong_column(invoice: RawInvoice, places: Places) -> Iterator[Issue]:
    for line, found in zip(invoice.lines, places.lines, strict=True):
        for field, place in found.items():
            if not place.own:
                message = (
                    f"{_the(field, line.line_no)} was found on this line, but only where another "
                    "value belongs. Check it by eye."
                )
                yield Issue("wrong-column", "warning", message, line.line_no, field)


def _weights(lines: tuple[RawLine, ...]) -> Iterator[Issue]:
    for line in lines:
        if line.net_kg is not None and line.gross_kg is not None and line.net_kg > line.gross_kg:
            message = (
                f"Line {line.line_no}: the net weight {line.net_kg:f} kg is more than the gross "
                f"weight {line.gross_kg:f} kg. Check they are not swapped."
            )
            yield Issue("net-over-gross", "warning", message, line.line_no, "net_kg")


def _line_sums(lines: tuple[RawLine, ...]) -> Iterator[Issue]:
    for line in lines:
        if None in (line.quantity, line.unit_price_usd, line.line_value_usd):
            continue  # already flagged as missing
        worked_out = line.quantity * line.unit_price_usd
        if abs(worked_out - line.line_value_usd) > CENT:
            message = (
                f"Line {line.line_no}: {line.quantity:f} x {line.unit_price_usd:f} is "
                f"{amount(worked_out)}, but the document says {amount(line.line_value_usd)}."
            )
            yield Issue("line-sum", "error", message, line.line_no, "line_value_usd")


def _fob_sum(invoice: RawInvoice) -> Iterator[Issue]:
    values = [line.line_value_usd for line in invoice.lines]
    total = invoice.header.fob_total_usd
    if total is None or not values or None in values:
        return  # already flagged as missing
    added = sum(values, Decimal(0))
    if abs(added - total) > max(CENT, HALF_CENT * len(values)):
        message = f"The lines add up to {amount(added)}, but the FOB total is {amount(total)}."
        yield Issue("fob-sum", "error", message, field="fob_total_usd")


def _cif_sum(header: RawHeader) -> Iterator[Issue]:
    parts = (header.fob_total_usd, header.freight_usd, header.insurance_usd)
    total = header.cif_total_usd
    if total is None or None in parts:
        return  # already flagged as missing
    added = sum(parts, Decimal(0))
    if abs(added - total) > CENT:
        message = (
            f"FOB, freight and insurance add up to {amount(added)}, "
            f"but the CIF total is {amount(total)}."
        )
        yield Issue("cif-sum", "error", message, field="cif_total_usd")


def _duplicates(lines: tuple[RawLine, ...]) -> Iterator[Issue]:
    for line_no, times in Counter(line.line_no for line in lines).items():
        if times > 1:
            message = f"Line number {line_no} is used {times} times."
            yield Issue("duplicate-line", "error", message, line_no)
    seen: dict[tuple[object, ...], int] = {}
    for line in lines:
        same = (line.raw_text, line.quantity, line.unit_price_usd, line.line_value_usd)
        first = seen.setdefault(same, line.line_no)
        if line.raw_text is not None and first != line.line_no:
            message = f"Line {line.line_no} repeats line {first}. Check it was not billed twice."
            yield Issue("duplicate-line", "warning", message, line.line_no)
