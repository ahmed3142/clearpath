"""The Round 1 mockup's sample consignment, as the API takes it, and ways to change it."""

import copy
import json
from pathlib import Path

from app.boe.models import ConsignmentIn

SAMPLE = json.loads(
    (Path(__file__).parent / "fixtures" / "sample_consignment.json").read_text(encoding="utf-8")
)


def sample_body(**changes) -> dict:
    """A fresh copy of the sample request, with top-level fields replaced."""
    return {**copy.deepcopy(SAMPLE), **changes}


def with_line(number: int, **changes) -> dict:
    """The sample with one invoice line's fields replaced."""
    body = sample_body()
    body["lines"] = [
        {**line, **changes} if line["lineNo"] == number else line for line in body["lines"]
    ]
    return body


def with_part(part: str, **changes) -> dict:
    """The sample with fields of one part (invoice, transport, lc...) replaced."""
    body = sample_body()
    body[part] = {**body[part], **changes}
    return body


def consignment(body: dict | None = None) -> ConsignmentIn:
    return ConsignmentIn.model_validate(body or sample_body())
