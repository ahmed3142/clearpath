"""POST /v1/hs/suggest: the top HS codes for each invoice line, with reasons and tax."""

from functools import lru_cache
from typing import Annotated

from fastapi import APIRouter
from pydantic import Field, StringConstraints, model_validator

from app.contracts import Contract, JsonDecimal
from app.duty.engine import total_tax_incidence
from app.duty.routes import RatesModel
from app.hs.encoder import OnnxEncoder
from app.hs.keyword import KeywordIndex
from app.hs.semantic import SemanticIndex
from app.hs.suggest import Suggester, Suggestion
from app.hs.vectors import check_codes, load_vectors, load_wording
from app.responses import ApiResponse, ok
from app.tariff.store import get_tariff

router = APIRouter(prefix="/v1/hs", tags=["hs"])

MODEL_NAME = "hs-bge-small-v1"
MAX_LINES = 100
MAX_DESCRIPTION = 500
MAX_LIMIT = 10
NOTE = (
    "Codes are ranked, not certain: an agent confirms every code before filing. "
    "Model scores order the codes; they are not probabilities."
)

Description = Annotated[
    str, StringConstraints(strip_whitespace=True, min_length=1, max_length=MAX_DESCRIPTION)
]


@lru_cache(maxsize=1)
def get_wording() -> dict[str, list[str]]:
    return load_wording()


@lru_cache(maxsize=1)
def get_suggester() -> Suggester:
    """Load the model, the vectors and the keyword index once, and check they agree."""
    tariff = get_tariff()
    vectors = load_vectors()
    check_codes(vectors, get_wording(), (line.code for line in tariff.lines))
    return Suggester(
        semantic=SemanticIndex(OnnxEncoder(), vectors),
        keyword=KeywordIndex((line.code, line.description) for line in tariff.lines),
        wording=get_wording(),
    )


class SuggestLineIn(Contract):
    line_no: Annotated[int, Field(ge=1)]
    description: Description


class SuggestRequest(Contract):
    lines: Annotated[list[SuggestLineIn], Field(min_length=1, max_length=MAX_LINES)]
    limit: Annotated[int, Field(ge=1, le=MAX_LIMIT)] = 3

    @model_validator(mode="after")
    def line_numbers_are_unique(self) -> "SuggestRequest":
        numbers = [line.line_no for line in self.lines]
        if len(numbers) != len(set(numbers)):
            raise ValueError("Two invoice lines share the same line number")
        return self


class CandidateOut(Contract):
    rank: int
    code: str
    description: str  # the code's own line in the First Schedule
    context: str | None  # the heading and groups above it, for lines that read "Other"
    short_description: str  # the Operative Tariff's one-line text
    rates: RatesModel | None
    tti_pct: JsonDecimal | None
    manual_reason: str | None
    model_rank: int | None
    model_score: float | None
    keyword_rank: int | None
    matched_words: list[str]
    reason: str


class SuggestLineOut(Contract):
    line_no: int
    candidates: list[CandidateOut]


class SuggestOut(Contract):
    model: str
    fiscal_year: str
    note: str
    lines: list[SuggestLineOut]


def _candidate(rank: int, suggestion: Suggestion, wording: list[str]) -> CandidateOut:
    line = get_tariff().get(suggestion.code)
    automatic = line.manual_reason is None
    return CandidateOut(
        rank=rank,
        code=suggestion.code,
        description=wording[-1],
        context=" > ".join(wording[:-1]) or None,
        short_description=line.description,
        rates=RatesModel.model_validate(line.published) if automatic else None,
        tti_pct=total_tax_incidence(line.published) if automatic else None,
        manual_reason=line.manual_reason,
        model_rank=suggestion.model_rank,
        model_score=None if suggestion.model_score is None else round(suggestion.model_score, 4),
        keyword_rank=suggestion.keyword_rank,
        matched_words=list(suggestion.matched_words),
        reason=suggestion.reason,
    )


@router.post("/suggest")
def suggest(request: SuggestRequest) -> ApiResponse[SuggestOut]:
    suggester = get_suggester()
    wording = get_wording()
    results = suggester.suggest_many([line.description for line in request.lines], request.limit)
    return ok(
        SuggestOut(
            model=MODEL_NAME,
            fiscal_year=get_tariff().fiscal_year,
            note=NOTE,
            lines=[
                SuggestLineOut(
                    line_no=line.line_no,
                    candidates=[
                        _candidate(rank, suggestion, wording[suggestion.code])
                        for rank, suggestion in enumerate(suggestions, start=1)
                    ],
                )
                for line, suggestions in zip(request.lines, results, strict=True)
            ],
        )
    )
