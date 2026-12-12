"""POST /v1/duty/calculate: the tax stack for a whole consignment."""

from decimal import ROUND_HALF_UP, Decimal
from typing import Annotated

from fastapi import APIRouter
from pydantic import Field, model_validator

from app.contracts import Contract, HsCode, JsonDecimal, Percent
from app.duty.engine import CENT, HUNDRED, DutyResult, TaxRates, allocate_by_value, calculate_duty
from app.responses import ApiResponse, ok

MAX_LINES = 500
SUMMED = ("av_bdt", "cd", "rd", "sd", "vat", "at", "ait", "total_tax", "av_plus_tax")

router = APIRouter(prefix="/v1/duty", tags=["duty"])

Usd = Annotated[JsonDecimal, Field(ge=0)]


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
    fob_usd: Annotated[JsonDecimal, Field(gt=0)]
    rates: RatesModel


class DutyRequest(Contract):
    exchange_rate: Annotated[JsonDecimal, Field(gt=0)]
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


def line_out(line: DutyLineIn, result: DutyResult) -> DutyLineOut:
    figures = {
        name: getattr(result, name)
        for name in DutyLineOut.model_fields
        if name not in {"line_no", "hs_code", "rates"}
    }
    return DutyLineOut(line_no=line.line_no, hs_code=line.hs_code, rates=line.rates, **figures)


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
        calculate_duty(
            line.fob_usd, share, TaxRates(**line.rates.model_dump()), request.exchange_rate
        )
        for line, share in zip(request.lines, shares, strict=True)
    ]
    lines = [line_out(line, r) for line, r in zip(request.lines, results, strict=True)]
    return ok(DutyResponse(lines=lines, totals=totals_of(results)))
