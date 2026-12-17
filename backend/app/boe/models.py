"""What the agent sends to build a Bill of Entry: the consignment as read from its documents.

Every value here comes from a document (invoice, packing list, B/L, L/C) or from the agent.
Nothing is filled in silently: a field left out stays blank on the draft.
"""

import datetime as dt
from decimal import Decimal
from typing import Annotated, Literal

from pydantic import Field, StringConstraints, model_validator

from app.contracts import Contract, ExchangeRate, HsCode, PositiveUsd, Usd
from app.permits.routes import MAX_ON_FILE, RuleId

MAX_LINES = 500
MAX_CONTAINERS = 50
MAX_PACKAGES = 1_000_000

Text = Annotated[str, StringConstraints(strip_whitespace=True, max_length=300)]
Name = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=200)]
Reference = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=40)]
Country = Annotated[str, StringConstraints(pattern=r"^[A-Z]{2}$")]
Kg = Annotated[Decimal, Field(ge=0, le=100_000_000, decimal_places=3)]
# Invoice amounts are in cents: a third decimal would make printed totals fail to match.
Money = Annotated[Usd, Field(decimal_places=2)]
PositiveMoney = Annotated[PositiveUsd, Field(decimal_places=2)]
Packages = Annotated[int, Field(ge=0, le=MAX_PACKAGES)]
Incoterm = Literal["EXW", "FCA", "FAS", "FOB", "CFR", "CPT", "CIF", "CIP", "DAP", "DPU", "DDP"]
# A BIN has 13 digits; 9- and 11-digit BINs are not valid for import or export.
Bin = Annotated[str, StringConstraints(pattern=r"^[0-9]{13}$")]
Mode = Literal["sea", "rail", "road", "air"]


class Importer(Contract):
    name: Name
    address: Text = ""
    bin: Bin


class Exporter(Contract):
    name: Name
    address: Text = ""
    country: Country


class Agent(Contract):
    name: Name
    address: Text = ""
    ain: Reference


class Transport(Contract):
    mode: Mode
    inland_mode: Mode | None = None  # from the port to the importer
    vessel: Text = ""  # name and voyage, or flight number
    flag: Country | None = None
    port_of_entry: Text = ""  # UN/LOCODE, such as BDCGP
    bl_number: Reference
    manifest: Text = ""  # IGM rotation number
    manifest_line: Annotated[int, Field(ge=1)] | None = None
    containers: Annotated[list[Reference], Field(default_factory=list, max_length=MAX_CONTAINERS)]
    packages: Annotated[Packages, Field(ge=1)]  # as the B/L counts them
    package_code: Annotated[str, StringConstraints(pattern=r"^[A-Z0-9]{2}$")] = "CT"
    package_kind: Annotated[str, StringConstraints(max_length=20)] = "cartons"
    gross_kg: Kg | None = None  # as the B/L gives it


class Invoice(Contract):
    number: Reference
    date: dt.date
    incoterm: Incoterm  # Incoterms 2020
    named_place: Text = ""
    freight_usd: Money
    insurance_usd: Money
    # Totals as printed on the invoice, checked against the lines.
    fob_total_usd: Money | None = None
    cif_total_usd: Money | None = None


class LetterOfCredit(Contract):
    number: Reference
    date: dt.date | None = None
    amount_usd: PositiveMoney
    bank_name: Text = ""
    branch: Text = ""


class Rate(Contract):
    usd_bdt: ExchangeRate
    as_of: dt.date
    source: Name  # such as "Bangladesh Bank weighted average"
    # True only for the customs rate in force on the day the B/E is registered.
    is_customs_rate: bool = False


class LineIn(Contract):
    line_no: Annotated[int, Field(ge=1)]
    description: Annotated[
        str, StringConstraints(strip_whitespace=True, min_length=1, max_length=500)
    ]
    hs_code: HsCode | None = None
    # Only the agent confirms a code. An unconfirmed one is used provisionally.
    hs_confirmed: bool = False
    quantity: Annotated[Decimal, Field(gt=0, le=1_000_000_000, decimal_places=3)]
    unit: Annotated[str, StringConstraints(pattern=r"^[A-Z]{1,6}$")] = "PCS"
    fob_usd: PositiveMoney
    net_kg: Kg
    gross_kg: Kg
    packages: Packages
    marks: Text = ""
    origin: Country

    @model_validator(mode="after")
    def a_confirmed_line_has_a_code(self) -> "LineIn":
        if self.hs_confirmed and self.hs_code is None:
            raise ValueError(f"Line {self.line_no} is marked confirmed but has no HS code")
        return self


class ConsignmentIn(Contract):
    reference: Reference  # the agent's own reference, Box 7
    office_code: Annotated[str, StringConstraints(pattern=r"^[0-9]{3}$")]
    declaration_type: Annotated[
        str, StringConstraints(strip_whitespace=True, min_length=1, max_length=10)
    ] = "IM 4"
    cpc: Annotated[str, StringConstraints(pattern=r"^[0-9]{4} [0-9]{3}$")] | None = None
    importer: Importer
    exporter: Exporter
    agent: Agent
    transport: Transport
    invoice: Invoice
    lc: LetterOfCredit | None = None
    exchange_rate: Rate
    payment_mode: Text = ""
    # Ids of permit rules whose document the importer already holds, e.g. "ccie-irc".
    on_file: Annotated[list[RuleId], Field(default_factory=list, max_length=MAX_ON_FILE)]
    lines: Annotated[list[LineIn], Field(min_length=1, max_length=MAX_LINES)]

    @model_validator(mode="after")
    def line_numbers_are_unique(self) -> "ConsignmentIn":
        numbers = [line.line_no for line in self.lines]
        if len(set(numbers)) != len(numbers):
            raise ValueError("Two invoice lines share the same line number")
        return self
