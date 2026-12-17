"""The stored tariff, as the rest of the app sees it."""

import re
from decimal import Decimal

import pytest

from app.duty.engine import TaxRates
from app.errors import InputError
from app.tariff.models import TariffLine
from app.tariff.store import TariffStore, get_tariff


@pytest.fixture(scope="module")
def tariff() -> TariffStore:
    return get_tariff()


def test_holds_the_full_tariff(tariff):
    assert len(tariff) > 7_400
    assert "8517.62.30" in tariff and "9999.99.99" not in tariff
    assert {code[:2] for code in tariff.codes} == {
        f"{n:02d}"
        for n in range(1, 98)
        if n != 77  # 77 is reserved in the HS worldwide
    }
    assert all(re.fullmatch(r"[0-9]{4}\.[0-9]{2}\.[0-9]{2}", code) for code in tariff.codes)


def test_knows_which_year_and_when(tariff):
    assert tariff.fiscal_year == "2026-27"
    assert tariff.fetched_on.year == 2026


@pytest.mark.parametrize(
    ("code", "cd", "sd", "vat", "ait", "rd", "at"),
    [
        ("8517.62.30", "10", "0", "0", "2", "0", "7.5"),
        ("8517.62.70", "25", "0", "15", "5", "5", "7.5"),
        ("9405.11.00", "25", "60", "15", "5", "5", "7.5"),
    ],
)
def test_rates_match_the_codes_checked_by_hand(tariff, code, cd, sd, vat, ait, rd, at):
    r = tariff.rates_for(code)

    assert (r.cd, r.sd, r.vat, r.ait, r.rd, r.at) == tuple(
        Decimal(v) for v in (cd, sd, vat, ait, rd, at)
    )


def test_unknown_code_says_so(tariff):
    with pytest.raises(InputError, match=r"9999\.99\.99 is not in the 2026-27 tariff"):
        tariff.rates_for("9999.99.99")


def test_fixed_taka_duty_is_refused_not_guessed(tariff):
    with pytest.raises(InputError, match=r"1701\.99\.00.*by hand"):
        tariff.rates_for("1701.99.00")


def test_every_automatic_line_uses_only_percentages(tariff):
    automatic = [line for line in tariff.lines if line.manual_reason is None]

    assert len(tariff) - len(automatic) < 40
    assert all(line.published.cd <= 25 for line in automatic)
    assert all(line.published.vat <= 15 for line in automatic)
    assert all(line.published.ait <= 20 for line in automatic)


@pytest.mark.parametrize(
    ("code", "amount"),
    [
        ("2404.12.10", "BDT 25.00 per ml"),  # vape liquid: the tariff shows a plain "25"
        ("2404.12.20", "BDT 15.00 per ml"),
        ("7106.91.00", "BDT 6.00 per 11.664 gm"),  # silver, per vori
        ("1701.99.00", "BDT 4000 per MT"),
    ],
)
def test_fixed_amounts_that_look_like_percentages_are_caught(tariff, code, amount):
    with pytest.raises(InputError, match=f"{re.escape(amount)}.*by hand"):
        tariff.rates_for(code)


@pytest.mark.parametrize("code", ["1806.31.00", "8504.40.10", "9403.30.00", "5208.11.00"])
def test_warns_where_nbr_sets_a_minimum_value(tariff, code):
    assert "minimum" in tariff.get(code).valuation_note
    assert "SRO 189" in tariff.get(code).valuation_note


@pytest.mark.parametrize("code", ["2710.12.62", "2709.00.00", "9004.10.00"])
def test_warns_on_lines_the_tariff_marks_as_tariff_value(tariff, code):
    assert "tariff value" in tariff.get(code).valuation_note


# "TV" in these means a television, not the tariff value marker.
@pytest.mark.parametrize("code", ["7308.90.91", "8529.90.29"])
def test_a_television_is_not_a_tariff_value(tariff, code):
    assert "TV" in tariff.get(code).description
    assert tariff.get(code).valuation_note is None


SAMPLE_CONSIGNMENT = [
    "8517.62.30",
    "8518.30.00",
    "8539.52.00",
    "8507.80.10",
    "8504.40.90",
    "8517.62.70",
]


# 3403.99.20 left the list under SRO 242-Ain/2026/72, from 1 July 2026.
@pytest.mark.parametrize("code", [*SAMPLE_CONSIGNMENT, "3403.99.20"])
def test_no_valuation_warning_where_none_applies(tariff, code):
    assert tariff.get(code).valuation_note is None


def test_two_lines_with_one_code_cannot_be_loaded():
    zero = TaxRates(*[Decimal(0)] * 6)
    twins = [TariffLine("0101.21.00", "One", zero), TariffLine("0101.21.00", "Two", zero)]

    with pytest.raises(ValueError, match=r"0101\.21\.00"):
        TariffStore(twins, "2026-27", get_tariff().fetched_on)
