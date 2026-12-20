"""What every reader takes and gives back, so that they can be swapped and compared."""

import datetime as dt
from dataclasses import dataclass
from decimal import Decimal
from typing import Protocol

from pydantic import ConfigDict

from app.contracts import Contract
from app.extract.document import Document


class ReaderError(Exception):
    """A reader gave no usable answer. The message is safe to show: no key, no document text."""


class AnswerError(ReaderError):
    """The reader answered, but not in the shape it was asked for. The call was still billed."""

    def __init__(self, message: str, usage: "Usage | None" = None) -> None:
        super().__init__(message)
        self.usage = usage


class Strict(Contract):
    model_config = ConfigDict(extra="forbid")


class RawHeader(Strict):
    """The invoice's own fields. None means the document does not print it."""

    number: str | None = None
    date: dt.date | None = None
    incoterm: str | None = None
    named_place: str | None = None
    currency: str | None = None
    fob_total_usd: Decimal | None = None
    freight_usd: Decimal | None = None
    insurance_usd: Decimal | None = None
    cif_total_usd: Decimal | None = None


class RawLine(Strict):
    line_no: int
    raw_text: str | None = None
    quantity: Decimal | None = None
    unit: str | None = None
    unit_price_usd: Decimal | None = None
    line_value_usd: Decimal | None = None
    country_of_origin: str | None = None  # two-letter ISO code
    net_kg: Decimal | None = None
    gross_kg: Decimal | None = None
    cartons: Decimal | None = None
    carton_nos: str | None = None


class Unread(Strict):
    """A field the reader did fill in, but not with a number or date: it is left blank."""

    line_no: int | None = None  # None for a header field
    field: str


class RawInvoice(Strict):
    header: RawHeader
    lines: tuple[RawLine, ...] = ()
    unread: tuple[Unread, ...] = ()


@dataclass(frozen=True, slots=True)
class Usage:
    model: str
    input_tokens: int = 0
    output_tokens: int = 0


@dataclass(frozen=True, slots=True)
class ReadResult:
    invoice: RawInvoice
    usage: Usage


class DocumentReader(Protocol):
    name: str

    def read(self, document: Document) -> ReadResult: ...
