"""Bill of Entry: POST /v1/boe/draft builds the boxed draft and runs the checks before filing."""

from fastapi import APIRouter

from app.boe.checks import Check, Result, permit_report, run_checks
from app.boe.draft import Draft, build_draft
from app.boe.models import ConsignmentIn
from app.boe.taxes import line_taxes, total_tax
from app.contracts import Contract
from app.permits.routes import PermitReportOut, refuse_unknown_ids
from app.permits.rules import get_rules
from app.responses import ApiResponse, ok
from app.tariff.store import get_tariff

router = APIRouter(prefix="/v1/boe", tags=["bill of entry"])


class CheckOut(Contract):
    """The frontend's ValidationCheck (src/lib/sample-data.ts)."""

    id: str
    title: str
    result: Result
    detail: str
    lines: list[int]
    sad_boxes: list[str]
    source: str | None

    @classmethod
    def of(cls, check: Check) -> "CheckOut":
        return cls(
            id=check.id,
            title=check.title,
            result=check.result,
            detail=check.detail,
            lines=list(check.lines),
            sad_boxes=list(check.sad_boxes),
            source=check.source,
        )


class BillOfEntryOut(Contract):
    draft: Draft
    checks: list[CheckOut]
    permits: PermitReportOut
    # Sum of the lines that have a tax. Provisional if any line is unconfirmed or untaxed.
    total_tax_bdt: int
    provisional: bool
    # No check fails or waits for the agent's confirmation.
    ready_to_file: bool


@router.post("/draft")
def draft(consignment: ConsignmentIn) -> ApiResponse[BillOfEntryOut]:
    book = get_rules()
    refuse_unknown_ids(consignment.on_file, book)
    tariff = get_tariff()
    taxes = line_taxes(consignment, tariff)
    report = permit_report(consignment, tariff, book)
    checks = run_checks(consignment, taxes, tariff, report)
    return ok(
        BillOfEntryOut(
            draft=build_draft(consignment, taxes),
            checks=[CheckOut.of(check) for check in checks],
            permits=PermitReportOut.of(report),
            total_tax_bdt=total_tax(taxes),
            provisional=any(tax.provisional or tax.duty is None for tax in taxes),
            ready_to_file=not any(check.blocking for check in checks),
        )
    )
