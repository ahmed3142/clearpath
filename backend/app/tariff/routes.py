"""GET /v1/tariff/{code}: one tariff line with its rates and total tax."""

from datetime import date

from fastapi import APIRouter

from app.contracts import Contract, HsCode, JsonDecimal
from app.duty.engine import total_tax_incidence
from app.duty.routes import RatesModel
from app.errors import InputError, NotFoundError
from app.responses import ApiResponse, ok
from app.tariff.store import get_tariff

router = APIRouter(prefix="/v1/tariff", tags=["tariff"])


class TariffLineOut(Contract):
    code: str
    description: str
    rates: RatesModel | None
    tti_pct: JsonDecimal | None
    manual_reason: str | None
    valuation_note: str | None
    fiscal_year: str
    fetched_on: date


@router.get("/{code}")
def tariff_line(code: HsCode) -> ApiResponse[TariffLineOut]:
    tariff = get_tariff()
    try:
        line = tariff.get(code)
    except InputError as error:
        raise NotFoundError(str(error)) from error
    automatic = line.manual_reason is None
    return ok(
        TariffLineOut(
            code=line.code,
            description=line.description,
            rates=RatesModel.model_validate(line.published) if automatic else None,
            tti_pct=total_tax_incidence(line.published) if automatic else None,
            manual_reason=line.manual_reason,
            valuation_note=line.valuation_note,
            fiscal_year=tariff.fiscal_year,
            fetched_on=tariff.fetched_on,
        )
    )
