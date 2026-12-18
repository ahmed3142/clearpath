"""One document in, one checked reading out: load, read, find each value, check the sums."""

import base64
import datetime as dt
import logging
from typing import Literal

from pydantic.alias_generators import to_camel

from app.contracts import Contract, JsonDecimal
from app.extract.checks import Issue, Severity, check
from app.extract.document import Document, Page
from app.extract.locate import Place, locate
from app.extract.schema import DocumentReader, ReaderError, ReadResult, Usage
from app.extract.worker import open_document

logger = logging.getLogger(__name__)

DOCUMENT = "commercial-invoice"
# Pixels left clear around a value, so that its box does not touch the letters.
MARGIN = 3


class BBox(Contract):
    """Percent of the page image's width and height, from its top left corner."""

    x: float
    y: float
    w: float
    h: float


class Source(Contract):
    document: Literal["commercial-invoice"] = DOCUMENT
    page: int
    # For a line's value, the line's place in the table. For the rest, the row of print.
    row: int
    bbox: BBox


class Field(Contract):
    value: str | JsonDecimal | None = None
    source: Source | None = None


class PageOut(Contract):
    page: int
    width: int
    height: int
    image: str


class HeaderOut(Contract):
    number: Field
    date: Field
    incoterm: Field
    named_place: Field
    currency: Field
    fob_total_usd: Field
    freight_usd: Field
    insurance_usd: Field
    cif_total_usd: Field


class LineOut(Contract):
    line_no: int
    row: int
    raw_text: Field
    quantity: Field
    unit: Field
    unit_price_usd: Field
    line_value_usd: Field
    country_of_origin: Field
    net_kg: Field
    gross_kg: Field
    cartons: Field
    carton_nos: Field


class IssueOut(Contract):
    code: str
    severity: Severity
    message: str
    line_no: int | None
    field: str | None


class ExtractOut(Contract):
    """The answer of POST /v1/extract."""

    reader: Literal["claude", "openai", "local"]
    pages: list[PageOut]
    header: HeaderOut
    lines: list[LineOut]
    issues: list[IssueOut]


class Extraction(ExtractOut):
    """The same, with what the reading cost, for comparing readers."""

    usage: Usage


def extract(
    content: bytes,
    filename: str,
    reader: DocumentReader,
    backup: DocumentReader | None = None,
) -> Extraction:
    """Opens, reads and checks one document."""
    return read_document(open_document(content, filename), reader, backup)


def read_document(
    document: Document, reader: DocumentReader, backup: DocumentReader | None = None
) -> Extraction:
    """Reads and checks a document that is already open.

    With a backup, a reader that fails is replaced by it, and an issue says so. Without one,
    its ReaderError is raised, so that a comparison of readers counts the failure.
    """
    notices: list[Issue] = []
    try:
        result = reader.read(document)
    except ReaderError as error:
        # The class and our own message only: never the key or the document.
        logger.warning("The %s reader failed: %s", reader.name, error)
        if backup is None:
            raise
        notices = [_backup_notice(error)]
        reader, result = backup, backup.read(document)
    return _extraction(reader.name, document, result, notices)


def _backup_notice(error: ReaderError) -> Issue:
    message = (
        f"{error} The simpler offline reader was used instead. "
        "Check every value against the document."
    )
    return Issue("backup-reader", "warning", message)


def _extraction(
    name: str, document: Document, result: ReadResult, notices: list[Issue]
) -> Extraction:
    invoice = result.invoice
    places = locate(document, invoice)
    header = {
        field: _field(getattr(invoice.header, field), places.header.get(field))
        for field in HeaderOut.model_fields
    }
    lines = []
    for row, (line, found) in enumerate(zip(invoice.lines, places.lines, strict=True), start=1):
        fields = {
            field: _field(getattr(line, field), found.get(field))
            for field in LineOut.model_fields
            if field not in ("line_no", "row")
        }
        lines.append(LineOut(line_no=line.line_no, row=row, **fields))
    return Extraction(
        reader=name,
        pages=[_page_out(page) for page in document.pages],
        header=HeaderOut(**header),
        lines=lines,
        issues=[_issue_out(issue) for issue in [*notices, *check(invoice, places)]],
        usage=result.usage,
    )


def _page_out(page: Page) -> PageOut:
    image = f"data:image/jpeg;base64,{base64.b64encode(page.image).decode()}"
    return PageOut(page=page.number, width=page.width, height=page.height, image=image)


def _field(value: object, place: Place | None) -> Field:
    if isinstance(value, dt.date):
        value = value.isoformat()
    if value is None or place is None:
        return Field(value=value)
    page, box = place.page, place.box
    left = _percent(box.x - MARGIN, page.width)
    right = _percent(box.right + MARGIN, page.width)
    top = _percent(box.y - MARGIN, page.height)
    bottom = _percent(box.bottom + MARGIN, page.height)
    bbox = BBox(x=left, y=top, w=round(right - left, 2), h=round(bottom - top, 2))
    return Field(value=value, source=Source(page=page.number, row=place.row, bbox=bbox))


def _percent(position: float, whole: int) -> float:
    return round(min(max(position / whole, 0), 1) * 100, 2)


def _issue_out(issue: Issue) -> IssueOut:
    return IssueOut(
        code=issue.code,
        severity=issue.severity,
        message=issue.message,
        line_no=issue.line_no,
        field=to_camel(issue.field) if issue.field else None,
    )
