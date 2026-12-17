"""The Bill of Entry as NBR's SAD form lays it out, filled from the consignment.

Box labels are copied from NBR's SAD hardcopy. "verified" says whether a primary source
confirms the box's meaning and how to fill it; otherwise the note says what it rests on.
Amounts are written as keyed into ASYCUDA World: western grouping, two decimals, no sign.
"""

from collections.abc import Sequence
from decimal import ROUND_HALF_UP, Decimal
from typing import Literal

from pydantic import Field

from app.boe.models import ConsignmentIn, LineIn, Mode
from app.boe.taxes import LineTax, invoice_value, total_tax
from app.boe.text import amount, country, day, numbered, sentence
from app.contracts import Contract, JsonDecimal
from app.duty.engine import CENT, HUNDRED, LANDING_CHARGE_PCT, DutyResult

FORM = "Detailed Declaration - New [2014] - S.A.D., hardcopy (ASYCUDA World)"
FORM_SOURCE = "https://bangladeshcustoms.gov.bd/download/Bill_of_Entry_SAD_form.pdf"
COLOUR_BAND = "Blue (import), NBR Order 120/2001 para 4(iv). Printed on A4, para 4(i)."
SECONDARY = "per a secondary source (unverified)"
OFFICES = {"301": "Customs House, Chattogram."}
# Transport mode codes, as a secondary source gives them.
MODE_CODES: dict[Mode, str] = {"sea": "1", "rail": "2", "road": "3", "air": "4"}
NOTES = (
    "Box labels are copied from NBR's SAD hardcopy. Boxes 18, 27, 29, 42, 43 and 45 have no "
    "printed label; their meaning comes from a secondary source.",
    "Box 47 on the template has only column headers (Type, Tax base, Rate, Amount, MP). The CD, "
    "RD, SD, VAT, AT, AIT rows are our layout; ASYCUDA tax-type codes are unverified.",
    "Boxes 50 to 54 (principal and transit) are not used for IM 4.",
    "ClearPath prepares this draft. The agent keys it into ASYCUDA World; ClearPath does not "
    "submit.",
)
TaxType = Literal["CD", "RD", "SD", "VAT", "AT", "AIT"]


class Part(Contract):
    label: str
    value: str


class Box(Contract):
    box: str
    label: str
    value: str
    parts: list[Part] = Field(default_factory=list)
    verified: bool
    note: str | None = None


class TaxRow(Contract):
    type: TaxType
    tax_base: int
    rate_pct: JsonDecimal
    amount: int
    mp: str = ""  # mode of payment, filled by ASYCUDA World on assessment


class Item(Contract):
    item_no: int
    line_no: int
    hs_code: str | None
    # Taxes worked out at a code the agent has not confirmed yet.
    provisional: bool
    boxes: list[Box]
    taxes: list[TaxRow]  # empty when the line has no tax; no_tax_reason says why
    tax_total: int | None
    # Why Box 47 is empty: no code yet, a code outside the tariff, or a duty worked by hand.
    no_tax_reason: str | None


class Draft(Contract):
    form: str
    form_source: str
    colour_band: str
    header: list[Box]
    general: list[Box]
    items: list[Item]
    accounting: list[Box]
    notes: list[str]


def box(
    number: str,
    label: str,
    value: str = "",
    *,
    verified: bool = True,
    note: str | None = None,
    parts: Sequence[tuple[str, str]] = (),
) -> Box:
    return Box(
        box=number,
        label=label,
        value=value,
        parts=[Part(label=name, value=text) for name, text in parts],
        verified=verified,
        note=note,
    )


def unused(number: str) -> Box:
    return box(number, "N/A", note="Not used.")


def party(name: str, address: str) -> str:
    return f"{name}, {address}" if address else name


def mode_box(number: str, label: str, mode: Mode | None) -> Box:
    if mode is None:
        return box(number, label, verified=False, note="Not given.")
    code = MODE_CODES[mode]
    return box(number, label, code, verified=False, note=f"{code} = {mode} {SECONDARY}.")


def header(c: ConsignmentIn) -> list[Box]:
    return [
        box("Office Code", "Office Code", c.office_code, note=OFFICES.get(c.office_code)),
        box(
            "Registration",
            "Registration",
            note="Blank in the draft. ASYCUDA World assigns it on registration.",
        ),
        box(
            "Manifest",
            "Manifest",
            c.transport.manifest,
            verified=False,
            note="IGM rotation number. The format is our assumption.",
        ),
    ]


def parties(c: ConsignmentIn) -> list[Box]:
    home_use = c.declaration_type == "IM 4"
    return [
        box(
            "1",
            "DECLARATION",
            c.declaration_type,
            verified=home_use,
            note="IM 4 = commercial import for home use (NBR e-payment brochure; NBR IM-4 "
            "statement)."
            if home_use
            else "Only IM 4 has been checked against an NBR source.",
        ),
        box(
            "2",
            "Consignor/Exporter",
            party(c.exporter.name, c.exporter.address),
            parts=[("BIN:", "")],
            note="Exporter BIN left blank.",
        ),
        box("3", "Page", "1 / 1"),
        unused("4"),
        box("5", "Items", str(len(c.lines))),
        box("6", "Tot pack.", str(c.transport.packages)),
        box("7", "Agent Reference number", c.reference, note="The agent's own reference."),
        box(
            "8",
            "Consignee/Importer",
            party(c.importer.name, c.importer.address),
            parts=[("BIN:", c.importer.bin)],
        ),
        unused("9"),
        unused("11"),
        unused("13"),
        box(
            "14",
            "Declarant/Agent",
            party(c.agent.name, c.agent.address),
            parts=[("AIN:", c.agent.ain)],
        ),
    ]


def origin(lines: Sequence[LineIn]) -> str:
    countries = {line.origin for line in lines}
    return country(countries.pop()) if len(countries) == 1 else "Various"


def journey(c: ConsignmentIn) -> list[Box]:
    t = c.transport
    vessel = " / ".join(part for part in (t.vessel, t.flag or "") if part)
    return [
        box(
            "15",
            "Country of export",
            country(c.exporter.country),
            parts=[("15 C. E. Code", c.exporter.country)],
            verified=False,
            note=f"ISO alpha-2 codes {SECONDARY}.",
        ),
        box("16", "Country of origin", origin(c.lines)),
        box(
            "17",
            "Country of destination",
            "Bangladesh",
            parts=[("17 C. D. Code", "BD")],
            verified=False,
            note=f"ISO alpha-2 code {SECONDARY}.",
        ),
        box(
            "18",
            "(no label printed)",
            vessel,
            verified=False,
            note=f"Vessel name and nationality {SECONDARY}.",
        ),
        box(
            "19",
            "CF",
            "1" if t.containers else "0",
            verified=False,
            note="Container flag. 1 = containerised is our assumption.",
        ),
        box(
            "20",
            "Delivery terms",
            f"{c.invoice.incoterm} {c.invoice.named_place.upper()}".strip(),
        ),
        unused("21"),
    ]


def rate_box(c: ConsignmentIn) -> Box:
    rate = c.exchange_rate
    shown = f"{rate.usd_bdt:.4f}"
    if rate.is_customs_rate and rate.as_of >= c.invoice.date:
        return box(
            "23", "Exch. rate", shown, note=f"Entered as the customs rate of {day(rate.as_of)}."
        )
    return box(
        "23",
        "Exch. rate",
        shown,
        verified=False,
        note=f"{rate.source}, {day(rate.as_of)}. Replace with the customs rate in force on "
        "the registration date.",
    )


def bank_box(c: ConsignmentIn) -> Box:
    lc = c.lc
    if lc is None:
        return box("28", "Financial and banking data", note="No LC entered.")
    return box(
        "28",
        "Financial and banking data",
        f"LC {lc.number}",
        parts=[
            ("Bank Code", ""),
            ("Branch", lc.branch),
            ("LC No", lc.number),
            ("Bank Name", lc.bank_name),
            ("Sector & Fund Src", ""),
        ],
        note="The LC number goes here. Bank code and sector/fund codes are left blank.",
    )


def money(c: ConsignmentIn) -> list[Box]:
    office = OFFICES.get(c.office_code)
    return [
        box("22", "Cur. Total Invoice Value", f"USD {amount(invoice_value(c))}"),
        rate_box(c),
        box(
            "24",
            "Nature of transac.",
            "01" if c.lc else "",
            verified=False,
            note=f"01 = LC {SECONDARY}." if c.lc else "No LC; other codes are unverified.",
        ),
        mode_box("25", "MOT", c.transport.mode),
        mode_box("26", "MOT Domestic", c.transport.inland_mode),
        box(
            "27",
            "(no label printed)",
            c.transport.port_of_entry,
            verified=False,
            note=f"Port of entry {SECONDARY}.",
        ),
        bank_box(c),
        box(
            "29",
            "(no label printed)",
            c.office_code,
            verified=False,
            note=f"Office of entry {SECONDARY}."
            + (f" {c.office_code} = {office}" if office else ""),
        ),
        box(
            "30",
            "Location of goods",
            verified=False,
            note="Filled after discharge. The code format is unverified.",
        ),
    ]


def documents(c: ConsignmentIn) -> list[Box]:
    t, invoice = c.transport, c.invoice
    reference = f"{invoice.number} / {numbered(invoice.date)}"
    return [
        box(
            "40",
            "BL/AWB/TR/RR No",
            t.bl_number,
            parts=[("S/L", str(t.manifest_line or ""))],
            note="S/L as the IGM line number is our assumption.",
        ),
        box(
            "44",
            "Add. info Documents Produced Certificates and authorization",
            f"INV {reference}",
            parts=[("CRF/EXP No", ""), ("UP/UD", ""), ("A.D.", ""), ("INV", reference)],
            note="Putting IRC or LCA in this box is unverified, so they are not entered.",
        ),
        box("48", "Account Current No"),
        box("49", "Warehouse Number / Period", note="Not warehoused."),
    ]


def tax_rows(duty: DutyResult) -> list[TaxRow]:
    rows: list[tuple[TaxType, int, Decimal, int]] = [
        ("CD", duty.av_bdt, duty.rates.cd, duty.cd),
        ("RD", duty.av_bdt, duty.rates.rd, duty.rd),
        ("SD", duty.sd_base, duty.rates.sd, duty.sd),
        ("VAT", duty.vat_base, duty.rates.vat, duty.vat),
        ("AT", duty.vat_base, duty.rates.at, duty.at),
        ("AIT", duty.av_bdt, duty.rates.ait, duty.ait),
    ]
    return [TaxRow(type=t, tax_base=base, rate_pct=pct, amount=due) for t, base, pct, due in rows]


def as_given(quantity: Decimal) -> str:
    """12 -> "12", 12.5 -> "12.5", 2000 -> "2,000": no rounding, no trailing zeros."""
    exponent = int(quantity.normalize().as_tuple().exponent)  # a finite Decimal's is an int
    return amount(quantity, max(0, -exponent))


def code_box(tax: LineTax) -> Box:
    line = tax.line
    if not line.hs_confirmed or line.hs_code is None:
        return box(
            "33", "HS Code", verified=False, note="Left blank until the agent confirms a code."
        )
    if not tax.in_tariff:
        return box(
            "33", "HS Code", line.hs_code, verified=False, note="Not in the Operative Tariff."
        )
    return box(
        "33",
        "HS Code",
        line.hs_code,
        note=f"8-digit code {line.hs_code.replace('.', '')} in the Operative Tariff. ASYCUDA "
        "input format not checked.",
    )


def value_boxes(tax: LineTax, rate: Decimal) -> list[Box]:
    fob = tax.line.fob_usd.quantize(CENT, ROUND_HALF_UP)
    landing = (tax.cif_usd * LANDING_CHARGE_PCT / HUNDRED).quantize(CENT, ROUND_HALF_UP)
    return [
        box(
            "42",
            "(no label printed)",
            amount(tax.cif_usd),
            verified=False,
            note=f"Item price in USD: FOB {amount(fob)} plus allocated freight and insurance "
            f"{amount(tax.cif_usd - fob)}. Box meaning {SECONDARY}.",
        ),
        box(
            "46",
            "Item Assessable value",
            amount(tax.duty.av_bdt) if tax.duty else "",
            note=f"BDT. (CIF {amount(tax.cif_usd)} + {LANDING_CHARGE_PCT}% landing "
            f"{amount(landing)}) x {rate:.4f}, rounded to whole taka."
            if tax.duty
            else f"No assessable value. {sentence(tax.problem or '')}",
        ),
    ]


def item(number: int, tax: LineTax, c: ConsignmentIn) -> Item:
    line, duty, t = tax.line, tax.duty, c.transport
    cpc = (c.cpc or " ").split(" ")
    boxes = [
        box(
            "31",
            "Packages and description of goods",
            line.description,
            parts=[
                ("Marks and numbers", line.marks),
                ("Fine/Penalty", ""),
                ("Nber of Pkgs", str(line.packages)),
                ("Pkg Code", t.package_code),
                ("Containers No(s)", ", ".join(t.containers)),
                ("Description of Goods", line.description),
            ],
            note=f"Pkg Code {t.package_code} ({t.package_kind}) is our assumption; the BD "
            "package code list was not checked.",
        ),
        box("32", "Item No.", str(number)),
        code_box(tax),
        box(
            "34",
            "C. O. Code",
            line.origin,
            verified=False,
            note=f"ISO alpha-2 country codes {SECONDARY}.",
        ),
        box("35", "Gross weight (kg)", amount(line.gross_kg)),
        box(
            "37",
            "CPC",
            c.cpc or "",
            parts=[("a", cpc[0]), ("b", cpc[1])],
            verified=False,
            note="4000 = home use with no previous procedure; 000 = no national code. Both "
            "meanings unverified.",
        ),
        box("38", "Net weight (kg)", amount(line.net_kg)),
        box("41", "Quant./Units", f"{as_given(line.quantity)} {line.unit}"),
        *value_boxes(tax, c.exchange_rate.usd_bdt),
    ]
    return Item(
        item_no=number,
        line_no=line.line_no,
        hs_code=line.hs_code,
        provisional=tax.provisional,
        boxes=boxes,
        taxes=tax_rows(duty) if duty else [],
        tax_total=duty.total_tax if duty else None,
        no_tax_reason=tax.problem,
    )


def accounting(c: ConsignmentIn, taxes: Sequence[LineTax]) -> list[Box]:
    complete = all(tax.duty and not tax.provisional for tax in taxes)
    caveat = "" if complete else " Provisional until every line has a confirmed code and a tax."
    return [
        box("B", "Mode of payment", c.payment_mode),
        box("B", "Assessment number / Date"),
        box("B", "Receipt number / Date"),
        box("B", "Guarantee / Date"),
        box("B", "DF/CVAT/FP BDT"),
        box(
            "B",
            "Total declaration BDT",
            amount(total_tax(taxes)),
            verified=complete,
            note="Sum of the box 47 totals. Excludes the 10% AIT on the C&F commission "
            f"(ITA 2023 s.122). ASYCUDA World's own rounding is not published, so its total "
            f"may differ by a few taka.{caveat}",
        ),
    ]


def build_draft(c: ConsignmentIn, taxes: Sequence[LineTax]) -> Draft:
    return Draft(
        form=FORM,
        form_source=FORM_SOURCE,
        colour_band=COLOUR_BAND,
        header=header(c),
        general=[*parties(c), *journey(c), *money(c), *documents(c)],
        items=[item(number, tax, c) for number, tax in enumerate(taxes, start=1)],
        accounting=accounting(c, taxes),
        notes=list(NOTES),
    )
