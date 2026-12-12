"""Bangladesh import duty, in plain arithmetic. No AI touches these numbers.

Bases (research notes, checked 2026-12-04):
  AV        = CIF + landing charge of 1% of CIF   Customs Valuation Rules 2000, rule 10(2)
  CD, RD    on AV
  SD        on AV + CD + RD                       VAT and SD Act 2012, s.57
  VAT, AT   on AV + CD + RD + SD                  VAT and SD Act 2012, s.28 and s.31
  AIT       on AV                                 Income Tax Act 2023, s.120

Rounding: USD to cents and BDT to whole taka, half up, each tax rounded before the next
base is built. ASYCUDA World's own rounding rules are not published, so a filed
declaration can differ by a few taka.
"""

from dataclasses import dataclass, fields
from decimal import ROUND_DOWN, ROUND_HALF_UP, Decimal

from app.errors import InputError

CENT = Decimal("0.01")
WHOLE = Decimal("1")
HUNDRED = Decimal("100")
LANDING_CHARGE_PCT = Decimal("1")


@dataclass(frozen=True, slots=True)
class TaxRates:
    """Percentages of the base, in the Operative Tariff's column order."""

    cd: Decimal
    sd: Decimal
    vat: Decimal
    ait: Decimal
    rd: Decimal
    at: Decimal

    def __post_init__(self) -> None:
        for field in fields(self):
            if getattr(self, field.name) < 0:
                raise InputError(f"Tax rate {field.name} cannot be negative")


@dataclass(frozen=True, slots=True)
class DutyResult:
    rates: TaxRates
    cif_usd: Decimal
    landing_charge_usd: Decimal
    av_usd: Decimal
    exchange_rate: Decimal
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
    effective_pct: Decimal
    tti_pct: Decimal


def percent_half_up(base: int, pct: Decimal) -> int:
    """pct% of a whole-taka base, rounded half up to whole taka."""
    return int((base * pct / HUNDRED).quantize(WHOLE, ROUND_HALF_UP))


def total_tax_incidence(rates: TaxRates) -> Decimal:
    """All six taxes as a percentage of AV, before rounding to taka. NBR calls this TTI."""
    cd, rd = rates.cd / HUNDRED, rates.rd / HUNDRED
    sd = rates.sd / HUNDRED * (1 + cd + rd)
    vat_base = 1 + cd + rd + sd
    share = cd + rd + sd + (rates.vat + rates.at) / HUNDRED * vat_base + rates.ait / HUNDRED
    return (share * HUNDRED).quantize(CENT, ROUND_HALF_UP)


def calculate_duty(
    fob_usd: Decimal,
    freight_insurance_usd: Decimal,
    rates: TaxRates,
    exchange_rate: Decimal,
) -> DutyResult:
    """The full tax stack for one invoice line at one HS code's rates."""
    if freight_insurance_usd < 0:
        raise InputError("Freight and insurance cannot be negative")
    if exchange_rate <= 0:
        raise InputError("Exchange rate must be above zero")
    fob = fob_usd.quantize(CENT, ROUND_HALF_UP)
    if fob <= 0:
        raise InputError("FOB value must be at least one cent")

    cif = fob + freight_insurance_usd.quantize(CENT, ROUND_HALF_UP)
    landing = (cif * LANDING_CHARGE_PCT / HUNDRED).quantize(CENT, ROUND_HALF_UP)
    av_usd = cif + landing
    av = int((av_usd * exchange_rate).quantize(WHOLE, ROUND_HALF_UP))
    if av == 0:
        raise InputError("The assessable value is less than one taka")

    cd = percent_half_up(av, rates.cd)
    rd = percent_half_up(av, rates.rd)
    sd_base = av + cd + rd
    sd = percent_half_up(sd_base, rates.sd)
    vat_base = sd_base + sd
    vat = percent_half_up(vat_base, rates.vat)
    at = percent_half_up(vat_base, rates.at)
    ait = percent_half_up(av, rates.ait)
    total = cd + rd + sd + vat + at + ait

    return DutyResult(
        rates=rates,
        cif_usd=cif,
        landing_charge_usd=landing,
        av_usd=av_usd,
        exchange_rate=exchange_rate,
        av_bdt=av,
        cd=cd,
        rd=rd,
        sd_base=sd_base,
        sd=sd,
        vat_base=vat_base,
        vat=vat,
        at=at,
        ait=ait,
        total_tax=total,
        av_plus_tax=av + total,
        effective_pct=(Decimal(total) / Decimal(av) * HUNDRED).quantize(CENT, ROUND_HALF_UP),
        tti_pct=total_tax_incidence(rates),
    )


def allocate_by_value(total_usd: Decimal, line_values: list[Decimal]) -> list[Decimal]:
    """Split a shipment-level cost over its lines by value, to the cent.

    Cents left over after rounding down go to the lines with the largest remainders, so
    the shares always add up to the total.
    """
    if any(v < 0 for v in line_values):
        raise InputError("Line values cannot be negative")
    weight = sum(line_values, Decimal(0))
    if weight == 0:
        raise InputError("At least one line needs a value to split costs over")

    total = total_usd.quantize(CENT, ROUND_HALF_UP)
    exact = [total * v / weight for v in line_values]
    floors = [share.quantize(CENT, ROUND_DOWN) for share in exact]
    spare_cents = int((total - sum(floors)) / CENT)
    by_remainder = sorted(range(len(exact)), key=lambda i: floors[i] - exact[i])
    topped_up = set(by_remainder[:spare_cents])
    return [floor + CENT if i in topped_up else floor for i, floor in enumerate(floors)]
