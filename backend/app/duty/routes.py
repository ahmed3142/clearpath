"""POST /v1/duty/calculate: the tax stack for a whole consignment."""

from decimal import ROUND_HALF_UP, Decimal
from typing import Annotated, Literal

from fastapi import APIRouter
from pydantic import Field, model_validator

from app.contracts import (
    Contract,
    ExchangeRate,
    HsCode,
    JsonDecimal,
    Percent,
    PositiveUsd,
    Usd,
)
from app.duty.engine import CENT, HUNDRED, DutyResult, TaxRates, allocate_by_value, calculate_duty
from app.errors import InputError
from app.responses import ApiResponse, ok
from app.tariff.store import get_tariff

MAX_LINES = 500
SUMMED = ("av_bdt", "cd", "rd", "sd", "vat", "at", "ait", "total_tax", "av_plus_tax")

router = APIRouter(prefix="/v1/duty", tags=["duty"])


class RatesModel(Contract):
    cd: Percent
    sd: Percent
    vat: Percent
    ait: Percent
    rd: Percent
    at: Percent


class DutyLineIn(Contract):
    line_no: Annotated[int, Field(ge=1)]
    hs_code: HsCode
    fob_usd: PositiveUsd
    # Leave out to use the tariff's own rates. Give them to test a "what if".
    rates: RatesModel | None = None


class DutyRequest(Contract):
    exchange_rate: ExchangeRate
    freight_usd: Usd
    insurance_usd: Usd
    lines: Annotated[list[DutyLineIn], Field(min_length=1, max_length=MAX_LINES)]

    @model_validator(mode="after")
    def line_numbers_are_unique(self) -> "DutyRequest":
        numbers = [line.line_no for line in self.lines]
        if len(set(numbers)) != len(numbers):
            raise ValueError("Two invoice lines share the same line number")
        return self


class DutyLineOut(Contract):
    line_no: int
    hs_code: str
    rates: RatesModel
    cif_usd: JsonDecimal
    landing_charge_usd: JsonDecimal
    av_usd: JsonDecimal
    exchange_rate: JsonDecimal
    av_bdt: int
    cd: int
    rd: int
    sd_base: int
    sd: int
    vat_base: int
    vat: int
    at: int
    ait: int
    total_tax: int
    av_plus_tax: int
    effective_pct: JsonDecimal
    tti_pct: JsonDecimal
    # "given" means the caller supplied the rates to test a what-if.
    rates_source: Literal["tariff", "given"]
    # Set when customs may tax a value other than the invoice price.
    valuation_note: str | None


class DutyTotals(Contract):
    av_bdt: int
    cd: int
    rd: int
    sd: int
    vat: int
    at: int
    ait: int
    total_tax: int
    av_plus_tax: int
    effective_pct: JsonDecimal


class DutyResponse(Contract):
    lines: list[DutyLineOut]
    totals: DutyTotals


def rates_for_lines(lines: list[DutyLineIn]) -> list[TaxRates]:
    """Rates for every line, or one message naming every line that has a problem."""
    tariff = get_tariff()
    rates: list[TaxRates] = []
    problems: list[str] = []
    for line in lines:
        try:
            if line.rates is None:
                rates.append(tariff.rates_for(line.hs_code))
            else:
                tariff.get(line.hs_code)  # given rates do not excuse a mistyped code
                rates.append(TaxRates(**line.rates.model_dump()))
        except InputError as error:
            problems.append(f"Line {line.line_no}: {error}")
    if problems:
        raise InputError(" ".join(f"{p.rstrip('.')}." for p in problems))
    return rates


def line_out(line: DutyLineIn, result: DutyResult) -> DutyLineOut:
    figures = {
        name: getattr(result, name)
        for name in DutyLineOut.model_fields
        if name in DutyResult.__dataclass_fields__ and name != "rates"
    }
    return DutyLineOut(
        line_no=line.line_no,
        hs_code=line.hs_code,
        rates=RatesModel.model_validate(result.rates),
        rates_source="tariff" if line.rates is None else "given",
        valuation_note=get_tariff().get(line.hs_code).valuation_note,
        **figures,
    )


def totals_of(results: list[DutyResult]) -> DutyTotals:
    sums = {name: sum(getattr(r, name) for r in results) for name in SUMMED}
    share = Decimal(sums["total_tax"]) / Decimal(sums["av_bdt"]) * HUNDRED
    return DutyTotals(**sums, effective_pct=share.quantize(CENT, ROUND_HALF_UP))


@router.post("/calculate")
def calculate(request: DutyRequest) -> ApiResponse[DutyResponse]:
    shares = allocate_by_value(
        request.freight_usd + request.insurance_usd, [line.fob_usd for line in request.lines]
    )
    results = [
        calculate_duty(line.fob_usd, share, rates, request.exchange_rate)
        for line, share, rates in zip(
            request.lines, shares, rates_for_lines(request.lines), strict=True
        )
    ]
    lines = [line_out(line, r) for line, r in zip(request.lines, results, strict=True)]
    return ok(DutyResponse(lines=lines, totals=totals_of(results)))
