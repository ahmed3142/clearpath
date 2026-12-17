"""Permit checks: POST /v1/permits/check for a consignment, GET /v1/permits/rules to review."""

from datetime import date
from typing import Annotated, Literal

from fastapi import APIRouter
from pydantic import Field, StringConstraints, model_validator

from app.contracts import Contract, HsCode
from app.errors import InputError
from app.permits.engine import InvoiceLine, PermitCheck, PermitReport, base_id, check_permits
from app.permits.rules import Rule, RuleBook, get_rules
from app.responses import ApiResponse, ok
from app.tariff.store import get_tariff

MAX_LINES = 500
MAX_ON_FILE = 100
MAX_DESCRIPTION = 500

router = APIRouter(prefix="/v1/permits", tags=["permits"])

RuleId = Annotated[str, StringConstraints(pattern=r"^[a-z0-9]+(-[a-z0-9]+)*$", max_length=80)]


class PermitLineIn(Contract):
    line_no: Annotated[int, Field(ge=1)]
    hs_code: HsCode
    # The invoice text, as printed. Some rules look for words in it, such as "bluetooth".
    description: Annotated[str, Field(max_length=MAX_DESCRIPTION)] = ""


class PermitRequest(Contract):
    lines: Annotated[list[PermitLineIn], Field(min_length=1, max_length=MAX_LINES)]
    # Ids of rules or checks whose document the importer already holds, e.g. "ccie-irc".
    on_file: Annotated[list[RuleId], Field(default_factory=list, max_length=MAX_ON_FILE)]

    @model_validator(mode="after")
    def line_numbers_are_unique(self) -> "PermitRequest":
        numbers = [line.line_no for line in self.lines]
        if len(set(numbers)) != len(numbers):
            raise ValueError("Two invoice lines share the same line number")
        return self


class PermitCheckOut(Contract):
    """The frontend's PermitCheck (src/lib/sample-data.ts), plus checkedOn and conditions."""

    id: str
    agency_short: str
    agency_full: str
    document: str
    clp_code: str | None
    clp_code_note: str | None
    lines: list[int]
    reason: str
    status: Literal["missing", "on file", "not required"]
    confidence: Literal["required", "check"]
    where_to_apply: str
    sources: list[str]
    checked_on: date | None
    conditions: list[str]

    @classmethod
    def of(cls, check: PermitCheck) -> "PermitCheckOut":
        return cls(
            id=check.id,
            agency_short=check.agency,
            agency_full=check.agency_full,
            document=check.document,
            clp_code=check.clp_code,
            clp_code_note=check.clp_code_note,
            lines=list(check.lines),
            reason=check.reason,
            status=check.status,
            confidence=check.confidence,
            where_to_apply=check.where_to_apply,
            sources=list(check.sources),
            checked_on=check.checked,
            conditions=list(check.conditions),
        )


class PermitReportOut(Contract):
    checks: list[PermitCheckOut]
    rules_checked: int
    agencies_covered: list[str]

    @classmethod
    def of(cls, report: PermitReport) -> "PermitReportOut":
        return cls(
            checks=[PermitCheckOut.of(item) for item in report.checks],
            rules_checked=report.rules_checked,
            agencies_covered=list(report.agencies_covered),
        )


class RuleOut(Contract):
    id: str
    agency_short: str
    agency_full: str
    scope: Literal["line", "consignment"]
    document: str
    clp_code: str | None
    confidence: Literal["required", "check"]
    hs_codes: list[str]
    reason: str
    sources: list[str]
    checked_on: date

    @classmethod
    def of(cls, rule: Rule) -> "RuleOut":
        prefixes = dict.fromkeys(p for clause in rule.clauses for p in clause.prefixes)
        return cls(
            id=rule.id,
            agency_short=rule.agency,
            agency_full=rule.agency_full,
            scope=rule.scope,
            document=rule.document,
            clp_code=rule.clp_code,
            confidence=rule.confidence,
            hs_codes=[dotted(prefix) for prefix in prefixes],
            reason=rule.reason,
            sources=list(rule.sources),
            checked_on=rule.checked,
        )


def refuse_unknown_ids(on_file: list[str], book: RuleBook) -> None:
    """A typo in a document id would leave the permit flagged as missing, so refuse it."""
    unknown = sorted(item for item in set(on_file) if base_id(item) not in book.ids)
    if unknown:
        raise InputError(f"No permit rule has the id {', '.join(unknown)}")


def dotted(prefix: str) -> str:
    """85176230 -> 8517.62.30, 851762 -> 8517.62, 8517 -> 8517, 85 -> 85."""
    parts = [prefix[:4], prefix[4:6], prefix[6:8]]
    return ".".join(part for part in parts if part)


@router.post("/check")
def check(request: PermitRequest) -> ApiResponse[PermitReportOut]:
    tariff = get_tariff()
    for line in request.lines:
        tariff.get(line.hs_code)  # a code that is not in the tariff is refused by name
    book = get_rules()
    refuse_unknown_ids(request.on_file, book)
    report = check_permits(
        [InvoiceLine(line.line_no, line.hs_code, line.description) for line in request.lines],
        book,
        on_file=request.on_file,
    )
    return ok(PermitReportOut.of(report))


@router.get("/rules")
def rules() -> ApiResponse[list[RuleOut]]:
    return ok([RuleOut.of(rule) for rule in get_rules().rules])
