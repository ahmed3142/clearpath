"""The offline reader: plain rules over word positions, with no network and no AI.

It is the backup for when the internet or a provider fails. It reads a value only when a label
or a column heading names it and it can mean one thing. Anything else is left out.
"""

import re
from collections import Counter
from collections.abc import Callable, Iterator, Sequence
from decimal import Decimal
from itertools import pairwise

from app.extract.countries import country_code
from app.extract.document import Document
from app.extract.layout import WRAP_GAP, Row, Table, cells_of, find_tables, gap, rows_of
from app.extract.schema import RawHeader, RawInvoice, RawLine, ReadResult, Usage
from app.extract.values import CURRENCIES, counted, date, number
from app.extract.words import Word, around

INCOTERMS = ("EXW", "FCA", "FAS", "FOB", "CFR", "CIF", "CPT", "CIP", "DAP", "DPU", "DDP")
# Where the seller's price stops: before the main freight, or after freight and insurance.
PRICED_FOB = frozenset({"FOB", "FCA", "FAS"})
PRICED_CIF = frozenset({"CIF", "CIP"})

NUMBER_LABEL = r"(commercial )?inv(oice)?\.? ?(no|number|num|#|ref)\b\.?"
DATE_LABELS = (r"(commercial )?inv(oice)?\.? date", r"date( of (issue|invoice))?")
TERMS_LABEL = (
    r"(incoterms?|(trade|price|delivery|shipping)? ?terms?( of (delivery|trade|price))?)\b"
)
CURRENCY_LABEL = r"(invoice )?currency"
ORIGIN_LABEL = r"(country of )?origin( of goods)?"
FOB_LABEL = r"(total )?fob\b[^\d:]*"
FREIGHT_LABEL = r"(add:? )?(ocean |sea |air )?freight( charges?| cost)?"
INSURANCE_LABEL = r"(add:? )?(marine |cargo )?insurance( premium| charges?| cost)?"
CIF_LABEL = r"(total )?cif\b[^\d:]*"
PLAIN_TOTAL_LABEL = r"(grand |invoice )?total( amount| value)?"

REFERENCE = re.compile(r"^(?=.*\d)[A-Z0-9][A-Z0-9/._-]*$", re.IGNORECASE)
NUMERIC = ("quantity", "unit_price_usd", "line_value_usd")


class LocalReader:
    name = "local"

    def read(self, document: Document) -> ReadResult:
        tables = find_tables(document)
        labels = Labels(document, tables)
        invoice = RawInvoice(header=_header(labels), lines=tuple(_lines(tables, labels)))
        return ReadResult(invoice, Usage(model="rules"))


class Labels:
    """Looks up what is printed beside a label, anywhere in the document.

    Each lookup gives the one value found, or None when there is none or when several differ.
    """

    def __init__(self, document: Document, tables: list[Table]) -> None:
        self.pages = [[cells_of(row) for row in rows_of(page.words)] for page in document.pages]
        self.scanned = any(page.text_source == "ocr" for page in document.pages)
        self.amounts = {t.page.number: t.column("line_value_usd") for t in tables}

    def text[T](
        self, label: str, parse: Callable[[str], T | None], under: bool = False
    ) -> T | None:
        """What follows the label in its cell, or fills the next cell, or the one under it."""
        found = []
        for _, rest, right, below in self._places(label):
            cells = [*right[:1], *(below if under else [])]
            nearby = [rest] if rest else [cell.text for cell in cells]
            found.append(next((v for text in nearby if (v := parse(text)) is not None), None))
        return _only(found)

    def money(self, label: str) -> Decimal | None:
        found = []
        for page, rest, right, _ in self._places(label):
            if rest:
                found.append(number(rest))
                continue
            amounts: list[Word] = []
            for cell in right:
                if number(cell.text) is not None:
                    amounts.append(cell)
                elif counted(cell.text) is None and cell.text.upper() not in CURRENCIES:
                    break  # another label starts here
            if len(amounts) > 1:  # a totals row under the table: keep the one under "Amount"
                column = self.amounts.get(page)
                amounts = [cell for cell in amounts if column is not None and column.holds(cell)]
            found.append(number(amounts[0].text) if len(amounts) == 1 else None)
        return _only(found)

    def _places(self, label: str) -> Iterator[tuple[int, str, Row, Row]]:
        pattern = re.compile(rf"^(?:{label})\s*(?:\([^)]*\))?\s*[:.#-]*\s*", re.IGNORECASE)
        for page, rows in enumerate(self.pages, start=1):
            for row, following in zip(rows, [*rows[1:], []], strict=True):
                for place, cell in enumerate(row):
                    match = pattern.match(cell.text)
                    if match is None:
                        continue
                    below = [c for c in following if c.x < cell.right and c.right > cell.x]
                    yield page, cell.text[match.end() :], row[place + 1 :], below


def _only[T](values: list[T | None]) -> T | None:
    distinct = {value for value in values if value is not None}
    return distinct.pop() if len(distinct) == 1 else None


def _header(labels: Labels) -> RawHeader:
    incoterm, place = labels.text(TERMS_LABEL, _terms) or (None, None)
    freight = labels.money(FREIGHT_LABEL)
    insurance = labels.money(INSURANCE_LABEL)
    fob = labels.money(FOB_LABEL)
    cif = labels.money(CIF_LABEL)
    total = labels.money(PLAIN_TOTAL_LABEL)
    # A plain "Total" is worth what the terms of sale say, unless charges were added to it.
    if fob is None and incoterm in PRICED_FOB and freight is None and insurance is None:
        fob = total
    if cif is None and incoterm in PRICED_CIF:
        cif = total
    dates = (labels.text(label, date, under=True) for label in DATE_LABELS)
    return RawHeader(
        number=labels.text(NUMBER_LABEL, _reference, under=True),
        date=next((day for day in dates if day is not None), None),
        incoterm=incoterm,
        named_place=place,
        currency=_currency(labels),
        fob_total_usd=fob,
        freight_usd=freight,
        insurance_usd=insurance,
        cif_total_usd=cif,
    )


def _reference(text: str) -> str | None:
    return text if REFERENCE.match(text) and date(text) is None else None


def _terms(text: str) -> tuple[str, str | None] | None:
    """("FOB", "Shenzhen, China") for "FOB Shenzhen, China (Incoterms 2020)"."""
    found = re.match(rf"^({'|'.join(INCOTERMS)})\b[\s:,-]*(.*)$", text.strip(), re.IGNORECASE)
    if found is None:
        return None
    place = re.split(r"\s*[(,;-]?\s*incoterms?\b", found[2], flags=re.IGNORECASE)[0]
    return found[1].upper(), place.strip(" .;-") or None


def _currency(labels: Labels) -> str | None:
    """The labelled currency, else the only one printed. "$" alone could be several."""
    labelled = labels.text(CURRENCY_LABEL, lambda text: CURRENCIES.get(text.upper().strip(".")))
    if labelled is not None:
        return labelled
    text = " ".join(cell.text for rows in labels.pages for row in rows for cell in row).upper()
    marks = re.findall(r"[A-Z]+\$?|[€£]", text)
    printed = Counter(CURRENCIES[mark] for mark in marks if mark in CURRENCIES)
    # On a scan one stray mark can look like a currency, so it must be there twice.
    if len(printed) != 1 or (labels.scanned and printed.total() < 2):
        return None
    return next(iter(printed))


def _lines(tables: list[Table], labels: Labels) -> list[RawLine]:
    one_origin = labels.text(ORIGIN_LABEL, country_code)
    items = [(table, item) for table in tables for item in _items(table)]
    lines = [_line(table, item, at, one_origin) for at, (table, item) in enumerate(items, start=1)]
    numbers = [line.line_no for line in lines]
    scanned = any(table.page.text_source == "ocr" for table in tables)
    if scanned and any(after <= before for before, after in pairwise(numbers)):
        # Tesseract misreads a lone digit easily. Out of order, it is not worth trusting.
        return [line.model_copy(update={"line_no": at}) for at, line in enumerate(lines, start=1)]
    return lines


def _items(table: Table) -> list[list[Row]]:
    """The rows of each line item. A row without its own numbers belongs to the nearest one."""
    rows = table.rows
    anchors = [index for index, row in enumerate(rows) if _is_item(table, row)]
    items: dict[int, list[Row]] = {index: [rows[index]] for index in anchors}
    for index, row in enumerate(rows):
        if index in items:
            continue
        before = max((a for a in anchors if a < index), default=None)
        after = min((a for a in anchors if a > index), default=None)
        owner = _owner(rows, index, before, after)
        if owner is not None and not _is_prose(table, row):
            items[owner].append(row)
    return [sorted(item, key=lambda row: around(row).centre) for item in items.values()]


def _is_item(table: Table, row: Row) -> bool:
    """A row with numbers of its own. One with a number lost counts too, and shows the gap."""
    values = sum(_amount(table.cell(row, field)) is not None for field in NUMERIC)
    if values >= 2 or not table.header:  # with no headings on the page, be strict
        return values >= 2
    numbered = values == 1 or table.cell(row, "line_no").strip(".").isdigit()
    return numbered and bool(table.cell(row, "raw_text"))


def _is_prose(table: Table, row: Row) -> bool:
    """Words running across the number columns: a note or an address, not a description."""
    return any(table.cell(row, field) for field in NUMERIC)


def _owner(rows: Sequence[Row], index: int, before: int | None, after: int | None) -> int | None:
    """The item a wrapped row belongs to: across the smaller gaps, the one above on a tie."""
    up = _widest_gap(rows[before : index + 1]) if before is not None else WRAP_GAP
    down = _widest_gap(rows[index : after + 1]) if after is not None else WRAP_GAP
    if min(up, down) >= WRAP_GAP:
        return None
    return after if down < up * 0.9 else before


def _widest_gap(rows: Sequence[Row]) -> float:
    """The widest step from one row to the next, in letter heights."""
    return max(gap(above, below) for above, below in pairwise(rows))


def _line(table: Table, item: list[Row], position: int, one_origin: str | None) -> RawLine:
    words = [word for row in item for word in row]
    cells = {
        column.field: table.cell(words, column.field) for column in table.columns if column.field
    }

    def cell(field: str) -> str:
        return cells.get(field, "")

    printed_no = re.sub(r"\D", "", cell("line_no"))
    amount = counted(cell("quantity"))
    return RawLine(
        line_no=int(printed_no) if printed_no else position,
        raw_text=cell("raw_text") or None,
        quantity=_amount(cell("quantity")),
        unit=cell("unit") or (amount[1] if amount else _unit_in_heading(table)),
        unit_price_usd=number(cell("unit_price_usd")),
        line_value_usd=number(cell("line_value_usd")),
        country_of_origin=country_code(cell("country_of_origin")) or one_origin,
        net_kg=_kilograms(cell("net_kg")),
        gross_kg=_kilograms(cell("gross_kg")),
        cartons=_amount(cell("cartons")),
        carton_nos=cell("carton_nos") or None,
    )


def _amount(text: str) -> Decimal | None:
    """A number with or without its unit: "500" or "500 PCS"."""
    with_unit = counted(text)
    return with_unit[0] if with_unit else number(text)


def _kilograms(text: str) -> Decimal | None:
    with_unit = counted(text)
    if with_unit is None:
        return number(text)
    return with_unit[0] if with_unit[1] in ("KG", "KGS") else None


def _unit_in_heading(table: Table) -> str | None:
    """PCS for a column headed "Qty (PCS)"."""
    column = table.column("quantity")
    found = re.search(r"\(([A-Za-z]+)\)", column.heading) if column else None
    return found[1].upper() if found else None
