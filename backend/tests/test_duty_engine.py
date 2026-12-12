"""The duty engine must reproduce the figures the Round 1 mockup published."""

import json
from decimal import Decimal
from pathlib import Path

import pytest

from app.duty.engine import (
    TaxRates,
    allocate_by_value,
    calculate_duty,
    percent_half_up,
    total_tax_incidence,
)

FIXTURE = json.loads((Path(__file__).parent / "fixtures" / "mockup_duty.json").read_text())
CASES = FIXTURE["cases"]
MONEY_FIELDS = {
    "avBdt": "av_bdt",
    "cd": "cd",
    "rd": "rd",
    "sdBase": "sd_base",
    "sd": "sd",
    "vatBase": "vat_base",
    "vat": "vat",
    "at": "at",
    "ait": "ait",
    "totalTax": "total_tax",
    "avPlusTax": "av_plus_tax",
}


def rates(**overrides: str) -> TaxRates:
    base = {"cd": "0", "rd": "0", "sd": "0", "vat": "0", "at": "0", "ait": "0"}
    return TaxRates(**{k: Decimal(v) for k, v in (base | overrides).items()})


def rates_from(raw: dict[str, float]) -> TaxRates:
    return TaxRates(**{k: Decimal(str(v)) for k, v in raw.items()})


def run_case(case: dict):
    return calculate_duty(
        fob_usd=Decimal(str(case["fobUsd"])),
        freight_insurance_usd=Decimal(str(case["freightInsuranceUsd"])),
        rates=rates_from(case["expected"]["rates"]),
        exchange_rate=Decimal(str(FIXTURE["exchangeRate"])),
    )


@pytest.mark.parametrize("case", CASES, ids=[c["name"] for c in CASES])
def test_matches_every_published_line_and_code(case):
    result = run_case(case)

    for published, ours in MONEY_FIELDS.items():
        assert getattr(result, ours) == case["expected"][published], published
    assert result.av_usd == Decimal(str(case["expected"]["avUsd"]))
    assert result.landing_charge_usd == Decimal(str(case["expected"]["landingChargeUsd"]))
    assert result.tti_pct == Decimal(str(case["expected"]["ttiPct"]))
    assert result.effective_pct == Decimal(str(case["expected"]["effectivePct"]))


def test_consignment_total_matches_published_total():
    confirmed = [run_case(c) for c in CASES if c["confirmed"]]

    assert len(confirmed) == 6
    assert (
        sum(r.total_tax for r in confirmed) == FIXTURE["publishedTotals"]["totalTax"] == 4_095_437
    )


def test_worked_example_with_supplementary_duty():
    # research/sad.md: FOB 10,000 + freight 600 + insurance 100, rate 124.75, all six taxes.
    result = calculate_duty(
        fob_usd=Decimal("10000"),
        freight_insurance_usd=Decimal("700"),
        rates=rates(cd="25", rd="5", sd="20", vat="15", at="7.5", ait="5"),
        exchange_rate=Decimal("124.75"),
    )

    assert result.av_bdt == 1_348_173
    assert (result.cd, result.rd, result.sd) == (337_043, 67_409, 350_525)
    assert (result.vat, result.at, result.ait) == (315_473, 157_736, 67_409)
    assert result.tti_pct == Decimal("96.10")


@pytest.mark.parametrize(
    ("tax", "expected"),
    [
        # Values from the Bangladesh Customs duty calculator, checked 2026-12-04.
        ({"cd": "25", "rd": "5", "vat": "15", "at": "7.5", "ait": "5"}, "64.25"),
        ({"cd": "10", "vat": "15", "at": "7.5", "ait": "5"}, "39.75"),
        ({"cd": "10", "at": "7.5", "ait": "2"}, "20.25"),
        ({"cd": "10", "vat": "15", "at": "7.5", "ait": "2"}, "36.75"),
        ({"cd": "25", "rd": "5", "sd": "60", "vat": "15", "at": "7.5", "ait": "5"}, "159.80"),
        ({"cd": "25", "rd": "5", "sd": "45", "vat": "15", "at": "7.5", "ait": "5"}, "135.91"),
    ],
)
def test_total_tax_incidence_matches_nbr_calculator(tax, expected):
    assert total_tax_incidence(rates(**tax)) == Decimal(expected)


def test_half_taka_rounds_up_not_to_even():
    assert percent_half_up(50, Decimal("1")) == 1
    assert percent_half_up(250, Decimal("1")) == 3
    assert percent_half_up(249, Decimal("1")) == 2


def test_zero_rates_mean_zero_tax():
    result = calculate_duty(Decimal("100"), Decimal("0"), rates(), Decimal("124.75"))

    assert result.total_tax == 0
    assert result.av_plus_tax == result.av_bdt


@pytest.mark.parametrize(
    ("kwargs", "message"),
    [
        ({"fob_usd": Decimal("0")}, "FOB"),
        ({"fob_usd": Decimal("-5")}, "FOB"),
        ({"freight_insurance_usd": Decimal("-1")}, "Freight"),
        ({"exchange_rate": Decimal("0")}, "Exchange rate"),
        ({"fob_usd": Decimal("0.004")}, "FOB"),
        ({"fob_usd": Decimal("0.01"), "exchange_rate": Decimal("0.3")}, "less than one taka"),
    ],
)
def test_rejects_impossible_inputs(kwargs, message):
    valid = {
        "fob_usd": Decimal("100"),
        "freight_insurance_usd": Decimal("1"),
        "rates": rates(cd="25"),
        "exchange_rate": Decimal("124.75"),
    }
    with pytest.raises(ValueError, match=message):
        calculate_duty(**(valid | kwargs))


def test_rejects_negative_rate():
    with pytest.raises(ValueError, match="cd"):
        rates(cd="-1")


def test_freight_and_insurance_split_matches_the_mockup():
    total = Decimal(str(FIXTURE["freightUsd"] + FIXTURE["insuranceUsd"]))
    lines = [c for c in CASES if c["confirmed"]]

    shares = allocate_by_value(total, [Decimal(str(c["fobUsd"])) for c in lines])

    assert shares == [
        Decimal(str(c["freightInsuranceUsd"])).quantize(Decimal("0.01")) for c in lines
    ]


def test_split_never_loses_a_cent():
    shares = allocate_by_value(Decimal("100.00"), [Decimal("1"), Decimal("1"), Decimal("1")])

    assert sum(shares) == Decimal("100.00")
    assert max(shares) - min(shares) <= Decimal("0.01")


@pytest.mark.parametrize(
    "values", [[], [Decimal("0"), Decimal("0")], [Decimal("1"), Decimal("-1")]]
)
def test_split_rejects_values_it_cannot_weigh(values):
    with pytest.raises(ValueError):
        allocate_by_value(Decimal("10"), values)
