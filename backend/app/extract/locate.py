"""Finds each value a reader gave back on the page, so the person can see where it came from.

A value that is not printed is never given a place. Numbers must match exactly. So must text,
except a description on a scan, where Tesseract itself may have misread a few letters.
"""

import datetime as dt
import re
from collections.abc import Callable, Iterable, Iterator, Sequence
from dataclasses import dataclass
from decimal import Decimal
from difflib import SequenceMatcher

from app.extract.countries import country_code
from app.extract.document import Document, Page
from app.extract.layout import WRAP_GAP, Row, Table, find_tables, gap, is_total, rows_of
from app.extract.schema import RawHeader, RawInvoice, RawLine
from app.extract.values import CURRENCIES, date_readings, number_readings
from app.extract.words import Word, around

# How much of a description must be on the page: all of it, or most of it when read by OCR.
MATCH_PDF = 1.0
MATCH_OCR = 0.85
# Shorter runs of matching letters only count when they are whole words.
MIN_RUN = 3
MAX_PHRASE = 8  # words in a date, a number, a country or a place

# Words on the same row that make one copy of a value likelier than another.
NEAR = {
    "number": r"inv",
    "date": r"date",
    "incoterm": r"term",
    "named_place": r"term",
    "currency": r"currency|amount|price|value",
    "fob_total_usd": r"fob|fca|exw|total|value|amount|sum",
    "freight_usd": r"freight|ocean|shipping|carriage",
    "insurance_usd": r"insur|premium",
    "cif_total_usd": r"cif|cip|total|value|amount|sum",
}
ORIGIN = re.compile(r"origin|made in", re.IGNORECASE)
NUMBERS = (
    "quantity",
    "unit_price_usd",
    "line_value_usd",
    "net_kg",
    "gross_kg",
    "cartons",
)
KEY_NUMBERS = ("quantity", "unit_price_usd", "line_value_usd")


@dataclass(frozen=True, slots=True)
class Place:
    page: Page
    row: int
    box: Word
    own: bool = True  # False: only found outside its column, or where another value already is


@dataclass(frozen=True, slots=True)
class PrintedRow:
    page: Page
    number: int  # counted from the top of the page, from 1
    words: Row


@dataclass(frozen=True, slots=True)
class Places:
    """Where each field was found. A field that is missing here was not found."""

    header: dict[str, Place]
    lines: list[dict[str, Place]]


Test = Callable[[str], bool]


def locate(document: Document, invoice: RawInvoice) -> Places:
    rows = [
        PrintedRow(page, index, row)
        for page in document.pages
        for index, row in enumerate(rows_of(page.words), start=1)
    ]
    tables = {table.page.number: table for table in find_tables(document)}
    anchors = _anchors(rows, invoice.lines)
    lines = []
    for index, line in enumerate(invoice.lines):
        band = _band(rows, anchors, index)
        lines.append(_locate_line(line, index + 1, band, rows, tables) if band else {})
    return Places(_locate_header(invoice.header, rows), lines)


# The header


def _locate_header(header: RawHeader, rows: Sequence[PrintedRow]) -> dict[str, Place]:
    places = {}
    for field, near in NEAR.items():
        value = getattr(header, field)
        if value is None:
            continue
        label = re.compile(near, re.IGNORECASE)
        test = _test(field, value)
        found = [(row, words) for row in rows for words in _phrases(row.words, test)]
        if field.endswith("_usd"):
            # A total of 1.00 is not the "1" of line 1, so an amount needs a label on its row.
            # Totals come last on an invoice.
            found = [place for place in reversed(found) if label.search(_text(place[0].words))]
        if found:
            # Right after its label, else on its label's row.
            row, words = max(found, key=lambda place: _nearness(label, *place))
            places[field] = Place(row.page, row.number, around(words))
    return places


def _nearness(label: re.Pattern[str], row: PrintedRow, words: Row) -> tuple[bool, bool]:
    return bool(label.search(_before(row, words))), bool(label.search(_text(row.words)))


def _before(row: PrintedRow, words: Row) -> str:
    """The few words printed just left of a value, with the value's first word."""
    start = row.words.index(words[0])
    return _text(row.words[max(0, start - 4) : start + 1])


def _test(field: str, value: object) -> Test:
    if isinstance(value, Decimal):
        return lambda text: value in number_readings(text)
    if isinstance(value, dt.date):
        return lambda text: value in date_readings(text)
    text_value = str(value)
    if field == "currency":
        return lambda text: _currency(text) == text_value.upper()
    if field == "country_of_origin":
        return lambda text: country_code(text) == text_value.upper()
    wanted = _squeeze(text_value)
    return lambda text: bool(wanted) and _squeeze(text) == wanted


def _currency(text: str) -> str | None:
    """USD for "USD", "(USD)" or "US$12.50"."""
    text = text.upper().strip("()[]:;,.")
    return CURRENCIES.get(text) or CURRENCIES.get(re.sub(r"[\d.,\s]+$", "", text))


def _squeeze(text: str) -> str:
    """Upper case with no spaces, one kind of dash, and no brackets or stops around it."""
    text = re.sub(r"[\u2010-\u2015]", "-", re.sub(r"\s", "", text.upper()))
    return text.strip(".,:;()[]#")


def _phrases(words: Row, test: Test) -> Iterator[Row]:
    """The shortest run of words that passes the test, for each word it can end on."""
    last_end = 0
    for start in range(len(words)):
        for end in range(start + 1, min(start + MAX_PHRASE, len(words)) + 1):
            if not _passes(words[start:end], test):
                continue
            if end > last_end:
                while end - start > 1 and _passes(words[start + 1 : end], test):
                    start += 1  # "No.: X" passes by its "X", so leave the label out
                yield words[start:end]
                last_end = end
            break


def _passes(words: Row, test: Test) -> bool:
    phrase = _text(words)
    return test(phrase) or test(re.split(r"[:#]", phrase, maxsplit=1)[-1])


# The line items


def _anchors(rows: Sequence[PrintedRow], lines: Sequence[RawLine]) -> list[int | None]:
    """The printed row that best carries each line's own values, each row used once."""
    anchors: list[int | None] = []
    readings = [[number_readings(word.text) for word in row.words] for row in rows]
    letters = [_letters(_text(row.words)) for row in rows]
    used: set[int] = set()
    for line in lines:
        numbers = [value for f in KEY_NUMBERS if (value := getattr(line, f)) is not None]
        words = {_letters(word) for word in (line.raw_text or "").split()} - {""}
        best, best_score = None, 1.0  # one shared number or word is not enough
        for index, row in enumerate(rows):
            if index in used:
                continue
            score = float(sum(any(n in found for found in readings[index]) for n in numbers))
            if words:
                score += 2 * sum(word in letters[index] for word in words) / len(words)
            # On a tie, take the first row after the line before.
            if score > best_score and row.words:
                best, best_score = index, score
        if best is not None:
            used.add(best)
        anchors.append(best)
    return anchors


def _band(
    rows: Sequence[PrintedRow], anchors: Sequence[int | None], index: int
) -> list[PrintedRow]:
    """The line's own row, then the rows of print it may wrap onto, by distance."""
    anchor = anchors[index]
    if anchor is None:
        return []
    band = [rows[anchor]]
    for step in (-1, 1):
        last, at = rows[anchor], anchor + step
        while 0 <= at < len(rows) and at not in anchors and _wraps(last, rows[at]):
            last = rows[at]
            band.append(last)
            at += step
    return sorted(band, key=lambda row: abs(row.number - rows[anchor].number))


def _wraps(row: PrintedRow, other: PrintedRow) -> bool:
    if row.page is not other.page or is_total(other.words):
        return False
    above, below = sorted((row, other), key=lambda row: row.number)
    return gap(above.words, below.words) < WRAP_GAP


def _locate_line(
    line: RawLine,
    position: int,
    band: Sequence[PrintedRow],
    rows: Sequence[PrintedRow],
    tables: dict[int, Table],
) -> dict[str, Place]:
    """`band` starts with the line's own row, then the rows around it by distance."""
    page = band[0].page
    table = tables.get(page.number)
    places: dict[str, Place] = {}
    taken: set[Word] = set()

    def put(field: str, words: Row, on: Page = page, own: bool = True) -> None:
        taken.update(words)
        places[field] = Place(on, position, around(words), own)

    if line.raw_text:
        words = _description(line.raw_text, band, table)
        if words:
            put("raw_text", words)
    for field in (*NUMBERS, "unit", "carton_nos", "country_of_origin"):
        value = getattr(line, field)
        if value is None:
            continue
        test = _test(field, value)
        if field == "unit":
            test = _unit_test(value)
        found = [words for row in band for words in _phrases(row.words, test)]
        column = table.column(field) if table else None
        # In its own column first, then words no other field took, then the nearest row.
        found.sort(key=lambda w: (column is None or not column.holds(around(w)), w[0] in taken))
        if found:
            best = found[0]
            own = column.holds(around(best)) if column else best[0] not in taken
            put(field, best, own=own or field not in NUMBERS)
        elif field == "unit" and table and (heading := _in_heading(table, value)):
            put(field, heading)
        elif field == "country_of_origin" and (shared := _shared_origin(rows, test)):
            put(field, shared[1], shared[0].page)
    return places


def _unit_test(unit: str) -> Test:
    """PCS in "PCS" or stuck to its number, as in "500PCS"."""
    wanted = _squeeze(unit)
    return lambda text: _squeeze(re.sub(r"^[\d.,\s]+", "", text)) == wanted


def _in_heading(table: Table, unit: str) -> Row:
    """The unit in a heading such as "Qty (PCS)"."""
    return [word for word in table.header if _squeeze(word.text) == _squeeze(unit)][:1]


def _shared_origin(rows: Sequence[PrintedRow], test: Test) -> tuple[PrintedRow, Row] | None:
    """One statement of origin for all the goods. A country in an address does not count."""
    for row in rows:
        if ORIGIN.search(_text(row.words)):
            for words in _phrases(row.words, test):
                return row, words
    return None


def _description(text: str, band: Sequence[PrintedRow], table: Table | None) -> Row:
    """The words that spell the description, which may wrap over several rows."""
    column = table.column("raw_text") if table else None
    in_order = sorted(band, key=lambda row: row.number)
    words = [word for row in in_order for word in row.words]
    if column is not None:
        words = [word for word in words if column.holds(word)] or words
    wanted = _letters(text)
    owners = [index for index, word in enumerate(words) for _ in _letters(word.text)]
    printed = "".join(_letters(word.text) for word in words)
    if not wanted:
        return []
    matched: list[int] = []
    for run in SequenceMatcher(None, printed, wanted, autojunk=False).get_matching_blocks():
        run_owners = owners[run.a : run.a + run.size]
        if run.size >= MIN_RUN or _whole_words(run_owners, owners):
            matched += run_owners
    needed = MATCH_PDF if band[0].page.text_source == "pdf" else MATCH_OCR
    if len(matched) < needed * len(wanted):
        return []
    return [words[index] for index in sorted(set(matched))]


def _whole_words(run: Sequence[int], owners: Sequence[int]) -> bool:
    return all(run.count(owner) == owners.count(owner) for owner in set(run))


def _letters(text: str) -> str:
    return "".join(letter for letter in text.upper() if letter.isalnum())


def _text(words: Iterable[Word]) -> str:
    return " ".join(word.text for word in words)
