"""Numbers and dates as invoices print them. Anything that could mean two things stays unread."""

import datetime as dt
import re
from decimal import Decimal

# More than any real amount has. Past this, JSON's numbers are no longer exact.
MAX_DIGITS = 15
MAX_LINE_NO_DIGITS = 9

CURRENCIES = {
    "USD": "USD",
    "US$": "USD",
    "U.S.$": "USD",
    "US DOLLAR": "USD",
    "US DOLLARS": "USD",
    "U.S. DOLLARS": "USD",
    "EUR": "EUR",
    "EURO": "EUR",
    "€": "EUR",
    "GBP": "GBP",
    "£": "GBP",
    "CNY": "CNY",
    "RMB": "CNY",
    "JPY": "JPY",
    "INR": "INR",
    "BDT": "BDT",
    "HKD": "HKD",
    "SGD": "SGD",
    "AED": "AED",
    "KRW": "KRW",
    "AUD": "AUD",
    "CAD": "CAD",
    "CHF": "CHF",
}
_CODES = "|".join(mark for mark in CURRENCIES if len(mark) == 3 and mark.isalpha())
_MONEY_MARK = rf"(?:{_CODES}|US)?\s*[$€£¥]?"
# 1234.50, 1,234.50 and the South Asian 1,23,456.00.
_NUMBER = r"\d+(?:\.\d+)?|\d{1,3}(?:,\d{2,3})*,\d{3}(?:\.\d+)?"
_AMOUNT = re.compile(rf"^{_MONEY_MARK}\s*({_NUMBER})$")
# 1.234,50 and 12,50, as much of Europe prints them.
_EUROPEAN = re.compile(rf"^{_MONEY_MARK}\s*(\d{{1,3}}(?:\.\d{{3}})*|\d+),(\d{{1,2}})$")
_COUNTED = re.compile(rf"^({_NUMBER})\s*([A-Z][A-Z()./]*)$")

_MONTHS = ("JAN", "FEB", "MAR", "APR", "MAY", "JUN", "JUL", "AUG", "SEP", "OCT", "NOV", "DEC")
_YEAR_FIRST = re.compile(r"^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})$")
_YEAR_LAST = re.compile(r"^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})$")
_DAY_MONTH = re.compile(r"^(\d{1,2})(?:ST|ND|RD|TH)?[-/. ]*([A-Z]{3,9})[-/., ]*(\d{4})$")
_MONTH_DAY = re.compile(r"^([A-Z]{3,9})[-/. ]*(\d{1,2})(?:ST|ND|RD|TH)?[-/., ]+(\d{4})$")


def number(text: str) -> Decimal | None:
    """The number printed, with or without a currency in front. None when in doubt."""
    found = _AMOUNT.match(text.strip().upper())
    return _decimal(found[1]) if found else None


def _decimal(printed: str) -> Decimal | None:
    value = Decimal(printed.replace(",", ""))
    return value if len(value.as_tuple().digits) <= MAX_DIGITS else None


def line_number(printed: str, position: int) -> int:
    """The line number printed, or the line's position when there is none to use."""
    usable = printed.isascii() and printed.isdigit() and len(printed) <= MAX_LINE_NO_DIGITS
    return int(printed) if usable else position


def counted(text: str) -> tuple[Decimal, str] | None:
    """(500, "PCS") for "500 PCS"."""
    found = _COUNTED.match(text.strip().upper())
    value = _decimal(found[1]) if found else None
    return (value, found[2].rstrip(".")) if found and value is not None else None


def number_readings(text: str) -> set[Decimal]:
    """Every number the text could stand for, to check a value against the page."""
    text = text.strip().strip("()[]:;*").rstrip(".,").upper()
    text = re.sub(r"/\s*[A-Z]+$", "", text)  # "12.50/PC"
    readings = set()
    plain = number(text)
    if plain is not None:
        readings.add(plain)
    with_unit = counted(text)
    if with_unit is not None:
        readings.add(with_unit[0])
    european = _EUROPEAN.match(text)
    if european:
        readings.add(Decimal(f"{european[1].replace('.', '')}.{european[2]}"))
    return readings


def date_readings(text: str) -> set[dt.date]:
    """Every date the text could stand for: 03/04/2026 is two, 2026-04-03 is one."""
    text = " ".join(text.upper().split()).strip(".,:;()")
    if found := _YEAR_FIRST.match(text):
        return _dates((int(found[1]), int(found[2]), int(found[3])))
    if found := _YEAR_LAST.match(text):
        first, second, year = (int(part) for part in found.groups())
        return _dates((year, second, first), (year, first, second))
    if found := _DAY_MONTH.match(text):
        return _dates((int(found[3]), _month(found[2]), int(found[1])))
    if found := _MONTH_DAY.match(text):
        return _dates((int(found[3]), _month(found[1]), int(found[2])))
    return set()


def date(text: str) -> dt.date | None:
    """The date printed. None when the day and the month cannot be told apart."""
    readings = date_readings(text)
    return readings.pop() if len(readings) == 1 else None


def _month(name: str) -> int:
    """0, which is no month, for a word that is not one."""
    full = {dt.date(2000, n, 1).strftime("%B").upper(): n for n in range(1, 13)}
    short = {month: n for n, month in enumerate(_MONTHS, start=1)}
    return full.get(name) or short.get(name) or (9 if name == "SEPT" else 0)


def _dates(*parts: tuple[int, int, int]) -> set[dt.date]:
    dates = set()
    for year, month, day in parts:
        try:
            dates.add(dt.date(year, month, day))
        except ValueError:
            continue
    return dates
