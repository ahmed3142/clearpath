from datetime import date
from decimal import Decimal

from app.boe.text import amount, country, day, lakh, numbered, percent, sentence


def test_amounts_use_western_grouping_with_fixed_decimals():
    assert amount(2208422) == "2,208,422.00"
    assert amount(Decimal("17527.5")) == "17,527.50"
    assert amount(Decimal("2199"), 1) == "2,199.0"
    assert amount(Decimal("0.005")) == "0.01"


def test_an_amount_of_any_length_is_written_out():
    assert amount(Decimal("12345678901234567890") * Decimal(10) ** 12).startswith("12,345,678,901,")
    assert amount(Decimal("1" * 40 + ".005")).endswith(",111.01")


def test_taka_uses_lakh_grouping():
    assert lakh(364390) == "৳3,64,390"
    assert lakh(4095437) == "৳40,95,437"
    assert lakh(999) == "৳999"
    assert lakh(1000) == "৳1,000"
    assert lakh(-765082) == "-৳7,65,082"


def test_percent_dates_and_countries():
    assert percent(Decimal("2.3781")) == "2.38%"
    assert day(date(2026, 12, 2)) == "2 Dec 2026"
    assert numbered(date(2026, 11, 12)) == "12-11-2026"
    assert country("CN") == "China"
    assert country("ZZ") == "ZZ"


def test_a_sentence_gets_one_full_stop():
    assert sentence("No HS code yet") == "No HS code yet."
    assert sentence("Work it out by hand.") == "Work it out by hand."
