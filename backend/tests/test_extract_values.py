import datetime as dt
from decimal import Decimal

import pytest

from app.extract.countries import country_code
from app.extract.values import counted, date, date_readings, number, number_readings


@pytest.mark.parametrize(
    ("text", "value"),
    [
        ("1,234.50", "1234.50"),
        ("USD 1,234.50", "1234.50"),
        ("US$12", "12"),
        ("$0.85", "0.85"),
        ("1,23,456.00", "123456.00"),
        ("500", "500"),
        ("1.234,50", None),  # could be a slip; the local reader leaves it
        ("12,50", None),
        ("123456789012345", "123456789012345"),
        ("1234567890123456", None),  # longer than any real amount, and than JSON keeps exact
        ("500 PCS", None),
        ("WIFI6", None),
        ("", None),
    ],
)
def test_number(text, value):
    assert number(text) == (None if value is None else Decimal(value))


def test_a_number_with_its_unit():
    assert counted("1,200 pcs.") == (Decimal(1200), "PCS")
    assert counted("12 W 5") is None


@pytest.mark.parametrize(
    ("text", "values"),
    [
        ("1.234,50", {"1234.50"}),
        ("(62.82)", {"62.82"}),
        ("12.50/PC", {"12.50"}),
        ("500PCS", {"500"}),
        ("6.20/PCS", {"6.20"}),
        ("AX3000", set()),
    ],
)
def test_number_readings_allow_every_way_to_print_it(text, values):
    assert number_readings(text) == {Decimal(value) for value in values}


@pytest.mark.parametrize(
    "text",
    ["2026-11-12", "12 Nov 2026", "12-NOV-2026", "November 12, 2026", "12th November 2026"],
)
def test_date(text):
    assert date(text) == dt.date(2026, 11, 12)


def test_a_date_that_could_be_two_days_is_not_read():
    assert date("03/04/2026") is None
    assert date_readings("03/04/2026") == {dt.date(2026, 4, 3), dt.date(2026, 3, 4)}
    assert date("13/04/2026") == dt.date(2026, 4, 13)
    assert date("04/04/2026") == dt.date(2026, 4, 4)


@pytest.mark.parametrize("text", ["12 Sept 2026", "Sep 12 2026"])
def test_september_has_three_spellings(text):
    assert date(text) == dt.date(2026, 9, 12)


@pytest.mark.parametrize("text", ["hello", "12 Foo 2026", "2026-13-40"])
def test_not_a_date(text):
    assert date(text) is None


@pytest.mark.parametrize(
    ("text", "code"),
    [
        ("CHINA", "CN"),
        ("P.R. China", "CN"),
        ("Made in China", "CN"),
        ("CN", "CN"),
        ("Viet Nam", "VN"),
        ("Shenzhen, China", None),
        ("Atlantis", None),
    ],
)
def test_country_code(text, code):
    assert country_code(text) == code
