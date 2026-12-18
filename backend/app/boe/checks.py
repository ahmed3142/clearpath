"""The checks run on a Bill of Entry before filing. Plain arithmetic and cited rules, no AI.

Each check says what it found in a sentence an agent can act on. "fail" and "confirm" block
filing; "warn" asks the agent to look; "pass" says what was checked. A check that does not
apply to the consignment (no L/C, no line with a known VAT wording risk) is left out.
"""

from collections.abc import Sequence
from dataclasses import dataclass, replace
from decimal import ROUND_HALF_UP, Decimal
from typing import Literal

from app.boe.models import ConsignmentIn
from app.boe.taxes import LineTax, fob_total, invoice_value
from app.boe.text import amount, day, lakh, percent, sentence
from app.duty.engine import CENT, HUNDRED, calculate_duty
from app.permits.engine import InvoiceLine, PermitCheck, PermitReport, and_list, check_permits
from app.permits.rules import RuleBook
from app.tariff.store import TariffStore

Result = Literal["fail", "confirm", "warn", "pass"]
ORDER: dict[Result, int] = {"fail": 0, "confirm": 1, "warn": 2, "pass": 3}
FREIGHT_CAP_PCT = Decimal(20)
FREIGHT_SOURCE = (
    "https://bangladeshcustoms.gov.bd/sro/9._SRO57-Law-2000-1821-Cus_2000_CustomsValuation"
    "(DeterminationOfValueForImportedGoods)Rules-2000_.pdf"
)
RATE_LAW = "Customs Act 2023 s.30 applies the rate in force on the registration date."


@dataclass(frozen=True, slots=True)
class Check:
    id: str
    title: str
    result: Result
    detail: str
    lines: tuple[int, ...] = ()
    sad_boxes: tuple[str, ...] = ()
    source: str | None = None

    @property
    def blocking(self) -> bool:
        return self.result in ("fail", "confirm")


@dataclass(frozen=True, slots=True)
class VatWording:
    """A code whose VAT exemption at import is worded more narrowly than the tariff shows."""

    title: str
    explanation: str
    vat_if_charged: Decimal
    source: str


VAT_WORDING = {
    "8517.62.30": VatWording(
        title="Router VAT exemption wording does not match the tariff",
        explanation=(
            'SRO 127-Ain/2026/332-Mushak exempts it at import only as "computer modem"; '
            '"router" appears only in the trader-stage table.'
        ),
        vat_if_charged=Decimal(15),
        source="https://nbr.gov.bd/uploads/sros/VAT_SRO-127.pdf",
    ),
}


def line_list(numbers: Sequence[int]) -> str:
    """[1] -> "line 1", [2, 6] -> "lines 2 and 6"."""
    names = [str(n) for n in numbers]
    return f"line{'s' if len(names) > 1 else ''} {and_list(names)}"


def numbers(lines: Sequence) -> tuple[int, ...]:
    return tuple(line.line_no for line in lines)


def invoice_sum(consignment: ConsignmentIn) -> Check:
    invoice = consignment.invoice
    fob = fob_total(consignment)
    cif = fob + invoice.freight_usd + invoice.insurance_usd
    found = (
        f"Lines add up to FOB USD {amount(fob)}. Plus freight {amount(invoice.freight_usd)} "
        f"and insurance {amount(invoice.insurance_usd)} gives CIF USD {amount(cif)}"
    )
    printed = [("FOB", invoice.fob_total_usd, fob), ("CIF", invoice.cif_total_usd, cif)]
    wrong = [
        f"the invoice prints {name} USD {amount(given)}"
        for name, given, worked in printed
        if given is not None and given.quantize(CENT) != worked
    ]
    detail = (
        f"{found}, the invoice total."
        if invoice.cif_total_usd is not None
        else f"{found}. The printed FOB total matches; no CIF total was entered."
    )
    check = Check(
        id="invoice-sum",
        title="Invoice total equals the sum of lines",
        result="pass",
        detail=detail,
        lines=numbers(consignment.lines),
        sad_boxes=("22", "42"),
    )
    if wrong:
        detail = f"{found}, but {' and '.join(wrong)}. Check each line against the invoice."
        return replace(
            check,
            title="Invoice total does not match the sum of lines",
            result="fail",
            detail=detail,
        )
    if invoice.cif_total_usd is None and invoice.fob_total_usd is None:
        detail = f"{found}. Enter the invoice's printed total to check the lines against it."
        return replace(check, title="Invoice total not entered", result="warn", detail=detail)
    return check


def mass_packages(consignment: ConsignmentIn) -> Check:
    lines, transport = consignment.lines, consignment.transport
    gross = sum((line.gross_kg for line in lines), Decimal(0))
    net = sum((line.net_kg for line in lines), Decimal(0))
    packed = sum(line.packages for line in lines)
    kind = transport.package_kind
    light = [line for line in lines if line.gross_kg < line.net_kg]
    problems = []
    if light:
        problems.append(f"gross mass is below net mass on {line_list(numbers(light))}")
    if transport.gross_kg is not None and transport.gross_kg != gross:
        problems.append(
            f"the B/L gives gross {amount(transport.gross_kg, 1)} kg but the lines add up to "
            f"{amount(gross, 1)} kg"
        )
    if packed != transport.packages:
        problems.append(f"the packing list counts {packed} {kind} but the B/L {transport.packages}")
    check = Check(
        id="mass-packages",
        title="Gross mass is at least net mass, and packages match the B/L",
        result="pass",
        detail=(
            f"Gross {amount(gross, 1)} kg against net {amount(net, 1)} kg, and gross is at least "
            f"net on every line. {packed} {kind} on the packing list and on the B/L."
        ),
        lines=numbers(lines),
        sad_boxes=("6", "35", "38"),
    )
    if not problems:
        return check
    detail = "; ".join(problems)
    return replace(
        check,
        title="Mass or package count does not add up",
        result="fail",
        detail=f"{detail[0].upper()}{detail[1:]}. Correct the weights or counts.",
        lines=numbers(light),
    )


def hs_in_tariff(consignment: ConsignmentIn, tariff: TariffStore) -> Check:
    year = f"FY{tariff.fiscal_year}"
    coded = [line for line in consignment.lines if line.hs_code]
    unknown = [line for line in coded if line.hs_code not in tariff]
    check = Check(
        id="hs-in-tariff",
        title=f"Every HS code exists in the {year} tariff",
        result="pass",
        detail=f"All {len(coded)} codes are in the {year} Operative Tariff.",
        lines=numbers(coded),
        sad_boxes=("33",),
    )
    if unknown:
        detail = " ".join(
            f"Line {line.line_no}: {line.hs_code} is not in the {year} Operative Tariff."
            for line in unknown
        )
        return replace(
            check,
            title=f"HS code not in the {year} tariff",
            result="fail",
            detail=f"{detail} Choose a code that is.",
            lines=numbers(unknown),
        )
    if not coded:
        return replace(
            check,
            title="No HS codes to check yet",
            result="confirm",
            detail="No line has an HS code yet.",
        )
    return check


def duty_by_hand(taxes: Sequence[LineTax]) -> Check | None:
    """Lines with a real code whose duty the app must not calculate."""
    manual = [tax for tax in taxes if tax.problem and tax.in_tariff]
    if not manual:
        return None
    return Check(
        id="duty-by-hand",
        title="Some taxes must be worked out by hand",
        result="confirm",
        detail=" ".join(f"Line {tax.line.line_no}: {sentence(tax.problem)}" for tax in manual)
        + " Until then the total tax leaves these lines out.",
        lines=tuple(tax.line.line_no for tax in manual),
        sad_boxes=("47",),
    )


def hs_confirmed(consignment: ConsignmentIn) -> Check:
    lines = consignment.lines
    uncoded = [line.line_no for line in lines if line.hs_code is None]
    pending = [line.line_no for line in lines if line.hs_code and not line.hs_confirmed]
    if not uncoded and not pending:
        return Check(
            id="hs-confirmed",
            title="Every HS code confirmed by the agent",
            result="pass",
            detail=f"The agent confirmed all {len(lines)} codes.",
            lines=numbers(lines),
            sad_boxes=("33",),
        )
    parts = []
    if pending:
        parts.append(
            f"The codes on {line_list(pending)} are suggestions the agent has not confirmed, "
            "so their taxes are provisional."
        )
    if uncoded:
        verb = "has" if len(uncoded) == 1 else "have"
        named = line_list(uncoded)
        parts.append(f"{named[0].upper()}{named[1:]} {verb} no code yet.")
    return Check(
        id="hs-confirmed",
        title="HS codes need your confirmation",
        result="confirm",
        detail=f"{' '.join(parts)} Confirm each code on the Classify step.",
        lines=tuple(sorted(pending + uncoded)),
        sad_boxes=("33",),
    )


def _listed(checks: Sequence[PermitCheck]) -> str:
    """A document rule (IRC, L/C) names no line while no line has a code."""
    return "; ".join(
        f"{c.agency} {c.document}" + (f" ({line_list(c.lines)})" if c.lines else "") for c in checks
    )


def permit_report(consignment: ConsignmentIn, tariff: TariffStore, book: RuleBook) -> PermitReport:
    """Permits for the lines whose code is in the tariff: the others are failed by hs-in-tariff."""
    lines = [
        InvoiceLine(line.line_no, line.hs_code, line.description)
        for line in consignment.lines
        if line.hs_code and line.hs_code in tariff
    ]
    return check_permits(lines, book, consignment.on_file)


def permits(report: PermitReport, unchecked: Sequence[int]) -> Check:
    """unchecked: lines with no code, or one outside the tariff, which the rules did not see."""
    absent = [c for c in report.checks if c.status == "missing"]
    missing = [c for c in absent if c.confidence == "required"]
    unsure = [c for c in absent if c.confidence == "check"]
    unfound = sorted({n for c in report.checks if c.status == "not required" for n in c.lines})
    rules = f"Checked against our {report.rules_checked} permit rules"
    if unfound:
        # The rest are document rules (IRC, L/C) that every line meets; the permits step
        # counts only the rules for goods, so say which ones found nothing.
        rules += f"; none of those for goods covers {line_list(unfound)}"
    if unchecked:
        rules += f"; not checked: {line_list(unchecked)}, which have no valid code yet"
    rules += "."
    check = Check(
        id="permits",
        title="Permits found are on file",
        result="pass",
        detail=f"Every permit our rules found is on file. {rules}",
        lines=tuple(sorted({n for c in [*missing, *unsure] for n in c.lines})),
        sad_boxes=("44",),
    )
    if missing:
        also = f" Also confirm: {_listed(unsure)}." if unsure else ""
        detail = (
            f"Not on file: {_listed(missing)}. Apply on BSW before filing, or the B/E will "
            f"stall.{also} {rules}"
        )
        source = missing[0].sources[0] if missing[0].sources else None
        return replace(
            check,
            title="Required permits are not on file",
            result="fail",
            detail=detail,
            source=source,
        )
    if unsure:
        detail = f"Confirm before filing: {_listed(unsure)}. {rules}"
        return replace(check, title="Permits to confirm", result="warn", detail=detail)
    return check


def vat_wording(taxes: Sequence[LineTax], rate: Decimal) -> list[Check]:
    """Lines whose VAT exemption may not hold at import, with the tax if it does not."""
    checks = []
    for tax in taxes:
        risk = VAT_WORDING.get(tax.line.hs_code or "")
        if risk is None or tax.duty is None or tax.duty.rates.vat >= risk.vat_if_charged:
            continue
        share = tax.cif_usd - tax.line.fob_usd.quantize(CENT, ROUND_HALF_UP)
        charged = replace(tax.duty.rates, vat=risk.vat_if_charged)
        alt = calculate_duty(tax.line.fob_usd, share, charged, rate)
        rise = lakh(alt.total_tax - tax.duty.total_tax)
        detail = (
            f"The Operative Tariff shows VAT {tax.duty.rates.vat.normalize():f}% for "
            f"{tax.line.hs_code}. {risk.explanation} If {risk.vat_if_charged}% VAT is charged, "
            f"tax on line {tax.line.line_no} rises by {rise} "
            f"(TTI {percent(alt.tti_pct)} instead of {percent(tax.duty.tti_pct)})."
        )
        checks.append(
            Check(
                id=f"vat-wording-{tax.line.line_no}",
                title=risk.title,
                result="warn",
                detail=detail,
                lines=(tax.line.line_no,),
                sad_boxes=("47",),
                source=risk.source,
            )
        )
    return checks


def lc_covers_invoice(consignment: ConsignmentIn) -> Check | None:
    lc = consignment.lc
    if lc is None:
        return None
    value = invoice_value(consignment)
    term = consignment.invoice.incoterm
    left = lc.amount_usd - value
    check = Check(
        id="lc-covers-invoice",
        title="LC value covers the invoice",
        result="pass",
        detail=(
            f"LC USD {amount(lc.amount_usd)} against invoice {term} USD {amount(value)}. "
            f"USD {amount(left)} left on the LC."
        ),
        sad_boxes=("28",),
    )
    if left >= 0:
        return check
    detail = (
        f"LC USD {amount(lc.amount_usd)} is USD {amount(-left)} short of the invoice's {term} "
        f"USD {amount(value)}. Have the LC amended before filing."
    )
    return replace(check, title="LC value does not cover the invoice", result="fail", detail=detail)


def exchange_rate(consignment: ConsignmentIn) -> Check:
    rate = consignment.exchange_rate
    shown = f"{rate.usd_bdt:.4f}"
    invoiced = consignment.invoice.date
    if rate.is_customs_rate and rate.as_of < invoiced:
        return Check(
            id="exchange-rate-date",
            title="Exchange rate is older than the invoice",
            result="warn",
            detail=(
                f"{shown} was entered as the customs rate of {day(rate.as_of)}, before the "
                f"invoice date {day(invoiced)}. {RATE_LAW} Replace it before filing."
            ),
            sad_boxes=("23",),
        )
    if rate.is_customs_rate:
        return Check(
            id="exchange-rate-date",
            title="Exchange rate entered as the customs rate",
            result="pass",
            detail=(
                f"{shown} was entered as the customs rate of {day(rate.as_of)} "
                f"({rate.source}). {RATE_LAW} Check it against the registration date."
            ),
            sad_boxes=("23",),
        )
    return Check(
        id="exchange-rate-date",
        title="Exchange rate is not yet the customs rate for the filing date",
        result="warn",
        detail=(
            f"{shown} is {rate.source} on {day(rate.as_of)}, not confirmed as the customs rate. "
            f"{RATE_LAW} Replace it before filing."
        ),
        sad_boxes=("23",),
    )


def freight_cap(consignment: ConsignmentIn) -> Check:
    fob = fob_total(consignment)
    freight = consignment.invoice.freight_usd
    share = (freight / fob * HUNDRED).quantize(CENT, ROUND_HALF_UP)
    rule = f"Valuation Rules 2000 rule 10(2) caps freight at {FREIGHT_CAP_PCT}% of FOB."
    check = Check(
        id="freight-cap",
        title="Freight is within the valuation cap",
        result="pass",
        detail=f"Freight USD {amount(freight)} is {percent(share)} of FOB. {rule}",
        sad_boxes=("46",),
        source=FREIGHT_SOURCE,
    )
    if share <= FREIGHT_CAP_PCT:
        return check
    return replace(
        check,
        title="Freight is above the valuation cap",
        result="warn",
        detail=f"{check.detail} Customs may assess a different value: keep the freight bill ready.",
    )


def run_checks(
    consignment: ConsignmentIn,
    taxes: Sequence[LineTax],
    tariff: TariffStore,
    report: PermitReport,
) -> list[Check]:
    """Every check that applies, the ones that block filing first."""
    found = [
        invoice_sum(consignment),
        mass_packages(consignment),
        hs_in_tariff(consignment, tariff),
        duty_by_hand(taxes),
        hs_confirmed(consignment),
        permits(report, [tax.line.line_no for tax in taxes if not tax.in_tariff]),
        *vat_wording(taxes, consignment.exchange_rate.usd_bdt),
        lc_covers_invoice(consignment),
        exchange_rate(consignment),
        freight_cap(consignment),
    ]
    checks = [check for check in found if check is not None]
    return sorted(checks, key=lambda check: ORDER[check.result])  # sorted() is stable
