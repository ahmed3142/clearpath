"""Each invoice line's value and taxes, worked out by the duty engine at the line's HS code.

A line the agent has not confirmed is taxed at its suggested code and marked provisional.
A line with no code, a code outside the tariff, or a duty that is not a plain percentage
gets no taxes and says why: the app never guesses a tax.
"""

from collections.abc import Sequence
from dataclasses import dataclass
from decimal import ROUND_HALF_UP, Decimal

from app.boe.models import ConsignmentIn, LineIn
from app.duty.engine import CENT, DutyResult, allocate_by_value, calculate_duty
from app.errors import InputError
from app.tariff.store import TariffStore

WITH_INSURANCE = frozenset({"CIF", "CIP", "DAP", "DPU", "DDP"})
WITH_FREIGHT = WITH_INSURANCE | {"CFR", "CPT"}


@dataclass(frozen=True, slots=True)
class LineTax:
    line: LineIn
    cif_usd: Decimal
    duty: DutyResult | None
    # Why there is no duty: no code yet, a code outside the tariff, or a non-percentage duty.
    problem: str | None
    in_tariff: bool

    @property
    def provisional(self) -> bool:
        return not self.line.hs_confirmed


def line_taxes(consignment: ConsignmentIn, tariff: TariffStore) -> list[LineTax]:
    lines = consignment.lines
    invoice = consignment.invoice
    shares = allocate_by_value(
        invoice.freight_usd + invoice.insurance_usd, [line.fob_usd for line in lines]
    )
    return [
        _line_tax(line, share, consignment.exchange_rate.usd_bdt, tariff)
        for line, share in zip(lines, shares, strict=True)
    ]


def _line_tax(line: LineIn, share: Decimal, rate: Decimal, tariff: TariffStore) -> LineTax:
    cif = line.fob_usd.quantize(CENT, ROUND_HALF_UP) + share
    if line.hs_code is None:
        return LineTax(line, cif, None, "No HS code yet", in_tariff=False)
    in_tariff = line.hs_code in tariff
    try:
        rates = tariff.rates_for(line.hs_code)
    except InputError as error:
        return LineTax(line, cif, None, str(error), in_tariff)
    return LineTax(line, cif, calculate_duty(line.fob_usd, share, rates, rate), None, in_tariff)


def total_tax(taxes: Sequence[LineTax]) -> int:
    return sum(tax.duty.total_tax for tax in taxes if tax.duty)


def fob_total(consignment: ConsignmentIn) -> Decimal:
    return sum((line.fob_usd for line in consignment.lines), Decimal(0)).quantize(CENT)


def invoice_value(consignment: ConsignmentIn) -> Decimal:
    """What the invoice charges: FOB, plus freight and insurance as its Incoterm includes.

    E and F terms leave carriage to the buyer. CFR and CPT include freight; CIF, CIP and the
    D terms, where the seller delivers to Bangladesh, include freight and insurance.
    """
    invoice = consignment.invoice
    value = fob_total(consignment)
    if invoice.incoterm in WITH_FREIGHT:
        value += invoice.freight_usd
    if invoice.incoterm in WITH_INSURANCE:
        value += invoice.insurance_usd
    return value
