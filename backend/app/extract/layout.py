"""Finds rows, cells and the line-item table from word positions. Plain rules, no AI."""

import re
from bisect import bisect, insort
from collections.abc import Iterable, Sequence
from dataclasses import dataclass
from itertools import pairwise

from app.extract.document import Document, Page
from app.extract.values import number
from app.extract.words import Word, around

Row = list[Word]

# Words whose centres differ by less than this part of the letter height share a row.
SAME_ROW = 0.45
# A gap wider than this many letter heights separates two cells.
CELL_GAP = 0.9
# How far below a header row, in letter heights, its second row can be: "Unit Price" / "(USD)".
HEADER_ROW_GAP = 2.0

# A wrapped line sits at most this many letter heights from the next line of its item.
WRAP_GAP = 2.2

# What a column's heading says, in the order to try: "carton nos" before "cartons".
HEADINGS = (
    ("hs_code", r"\bh\.?s\.?\b|\bhsn\b|tariff"),
    ("carton_nos", r"\b(carton|ctn|case|pkg|package|c)s?\b.*\b(no|nos|number|numbers|marks)\b"),
    ("cartons", r"\b(cartons?|ctns?|cases|packages|pkgs)\b"),
    ("country_of_origin", r"\borigin\b|\bcoo\b|made in"),
    ("net_kg", r"\bnet\b|\bn\.?\s?w\b"),
    ("gross_kg", r"\bgross\b|\bg\.?\s?w\b"),
    ("raw_text", r"description|particulars|commodity|\bgoods\b|\bproduct\b"),
    ("unit_price_usd", r"\bprice\b|\brate\b|unit (cost|value)"),
    ("quantity", r"\bqty\b|quantity"),
    ("line_value_usd", r"\bamount\b|\bvalue\b|\btotal\b"),
    ("unit", r"^(unit|units|uom|u/m)$"),
    ("line_no", r"^(#|s/?n|(sl|sr|s|line|item|ln)?\.?\s?/?(no|nr|#)?)$"),
)
# Weights in anything but kilograms are left out rather than shown as kilograms.
NOT_KG = re.compile(r"\b(lbs?|pounds?|g|grams?|gms?|tons?|mt)\b")
# A row that starts like this, with fewer than three numbers, ends the line items.
TOTAL_ROW = re.compile(
    r"^((sub|grand)[- ]?)?total\b|^(fob|cif|cfr|freight|insurance|say|carried|discount|less)\b",
    re.IGNORECASE,
)
# A table needs these to be the invoice's lines and not a packing list.
MONEY_COLUMNS = frozenset({"unit_price_usd", "line_value_usd"})


@dataclass(frozen=True, slots=True)
class Column:
    field: str | None  # None for a column we do not use
    heading: str
    left: float
    right: float

    def holds(self, word: Word) -> bool:
        return self.left <= word.middle < self.right


@dataclass(frozen=True, slots=True)
class Table:
    """The part of one page that holds line items, from its headings down to its totals."""

    page: Page
    columns: tuple[Column, ...]
    header: tuple[Word, ...]
    rows: tuple[Row, ...]

    def column(self, field: str) -> Column | None:
        return next((column for column in self.columns if column.field == field), None)

    def cell(self, row: Iterable[Word], field: str) -> str:
        column = self.column(field)
        return " ".join(word.text for word in row if column is not None and column.holds(word))


def rows_of(words: Iterable[Word]) -> list[Row]:
    """Words grouped into lines of print, top to bottom, each from left to right.

    A word joins the row whose last word is level with it, so a row may drift up or down the
    page a little, as it does on a photo.
    """
    rows: list[Row] = []
    ends: list[tuple[float, int]] = []  # how far down each row's last word is, in order
    for word in sorted(words, key=lambda word: word.x):
        at = bisect(ends, (word.centre, 0))
        nearby = range(max(at - 1, 0), min(at + 1, len(ends)))
        nearest = min(nearby, key=lambda i: abs(ends[i][0] - word.centre), default=None)
        if nearest is not None and _level(rows[ends[nearest][1]][-1], word):
            _, row = ends.pop(nearest)
            rows[row].append(word)
        else:
            row = len(rows)
            rows.append([word])
        insort(ends, (word.centre, row))
    return sorted(rows, key=lambda row: around(row).centre)


def _level(a: Word, b: Word) -> bool:
    return abs(a.centre - b.centre) < SAME_ROW * max(a.h, b.h)


def gap(above: Row, below: Row) -> float:
    """The step from one row down to the next, in letter heights."""
    a, b = around(above), around(below)
    return (b.centre - a.centre) / max(a.h, b.h)


def cells_of(row: Row) -> list[Word]:
    """A row's words joined into cells wherever the gap between them is small."""
    cells = [[row[0]]]
    for before, word in pairwise(row):
        if word.x - before.right > CELL_GAP * max(before.h, word.h):
            cells.append([word])
        else:
            cells[-1].append(word)
    return [around(cell) for cell in cells]


def page_text(page: Page) -> str:
    """The page as plain text, one line per row, with wide gaps kept between cells."""
    return "\n".join("   ".join(c.text for c in cells_of(row)) for row in rows_of(page.words))


def find_tables(document: Document) -> list[Table]:
    """The invoice table on each page. A page with no heading row carries on the last one."""
    tables: list[Table] = []
    for page in document.pages:
        rows = rows_of(page.words)
        found = _header(rows)
        if found is not None:
            headings, end = found
            body = _items_part(rows[end:])
            header = tuple(word for heading in headings for word in heading)
            columns = _columns(headings, body)
        elif tables and tables[-1].page.width == page.width:
            body, header, columns = _items_part(rows), (), tables[-1].columns
        else:
            continue
        tables.append(Table(page, columns, header, tuple(body)))
    return tables


def _items_part(rows: Sequence[Row]) -> list[Row]:
    """The rows before the totals."""
    end = next((index for index, row in enumerate(rows) if is_total(row)), len(rows))
    return list(rows[:end])


def is_total(row: Row) -> bool:
    cells = cells_of(row)
    numbers = sum(number(cell.text) is not None for cell in cells)
    return numbers < 3 and TOTAL_ROW.match(cells[0].text) is not None


def _header(rows: Sequence[Row]) -> tuple[list[Row], int] | None:
    """The headings, each as its words, and where the rows under them start."""
    best: tuple[int, int, int] | None = None
    for size in (1, 2, 3):  # on a tie the fewest rows win
        for start in range(len(rows) - size + 1):
            block = rows[start : start + size]
            if not _could_be_header(block):
                continue
            fields = {field_of(_text(heading)) for heading in _stack(block)} - {None}
            if "raw_text" not in fields or not fields & MONEY_COLUMNS or len(fields) < 3:
                continue
            if best is None or len(fields) > best[0]:
                best = (len(fields), start, start + size)
    if best is None:
        return None
    _, start, end = best
    while end < len(rows) and _belongs_to_header(rows[start:end], rows[end]):
        end += 1
    return _stack(rows[start:end]), end


def _could_be_header(block: Sequence[Row]) -> bool:
    """Rows close together, with no plain numbers and no "label: value" in them."""
    words = [word.text for row in block for word in row]
    if any(number(text) is not None or re.search(r"\w:$", text) for text in words):
        return False
    return all(gap(above, below) < HEADER_ROW_GAP for above, below in pairwise(block))


def _belongs_to_header(header: Sequence[Row], row: Row) -> bool:
    """A further header row such as "(USD)", and not the first words of a description."""
    others = [h for h in _stack(header) if field_of(_text(h)) != "raw_text"]
    under_another = any(_overlap(around(h), word) > 0 for h in others for word in row)
    return under_another and _could_be_header([header[-1], row])


def _stack(block: Sequence[Row]) -> list[Row]:
    """Headings printed over two or three rows, put back together by what is above what."""
    headings: list[Row] = []
    for row in block:
        for cell in _split(row):
            box = around(cell)
            above = [h for h in headings if _overlap(around(h), box) > 0]
            if above:
                max(above, key=lambda h: _overlap(around(h), box)).extend(cell)
            else:
                headings.append(cell)
    return sorted(headings, key=lambda heading: around(heading).x)


def _split(row: Row) -> list[Row]:
    """Like cells_of, but with the words kept. Headings sit closer together than values do."""
    cells = [[row[0]]]
    for before, word in pairwise(row):
        if word.x - before.right > 0.6 * max(before.h, word.h):
            cells.append([word])
        else:
            cells[-1].append(word)
    return cells


def _overlap(a: Word, b: Word) -> float:
    return min(a.right, b.right) - max(a.x, b.x)


def _text(words: Iterable[Word]) -> str:
    return " ".join(word.text for word in words)


def field_of(heading: str) -> str | None:
    text = " ".join(re.sub(r"[()\[\]:*]", " ", heading.lower()).split())
    for field, pattern in HEADINGS:
        if re.search(pattern, text):
            if field == "hs_code":
                return None
            if field in ("net_kg", "gross_kg") and NOT_KG.search(re.sub(pattern, "", text)):
                return None
            return field
    return None


def _columns(headings: list[Row], body: Sequence[Row]) -> tuple[Column, ...]:
    """Each heading with the stretch of the page its values sit in."""
    boxes = [around(heading) for heading in headings]
    fields = [field_of(_text(heading)) for heading in headings]
    gutters = [_gutter(a, b, body) for a, b in pairwise(boxes)]
    edges = [0.0, *gutters, float("inf")]
    return tuple(
        # Two headings that read as the same field: we cannot tell which one is meant.
        Column(field if fields.count(field) == 1 else None, _text(heading), left, right)
        for field, heading, (left, right) in zip(fields, headings, pairwise(edges), strict=True)
    )


def _gutter(left: Word, right: Word, body: Sequence[Row]) -> float:
    """Where to split two columns: the widest stretch between them that fewest words cross."""
    start, end = left.middle, right.middle
    cells = [cell for row in body for cell in row if cell.right > start and cell.x < end]
    edges = sorted({start, end, *(min(max(x, start), end) for c in cells for x in (c.x, c.right))})
    stretches = [
        (sum(cell.x < b and cell.right > a for cell in cells), a - b, (a + b) / 2)
        for a, b in pairwise(edges)
    ]
    return min(stretches)[2] if stretches else (start + end) / 2
