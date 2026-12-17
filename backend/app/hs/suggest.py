"""The top HS codes for an invoice line, ranked by our model, with reasons.

Our model reads meaning ("earbuds" finds headphones); keyword search only matches words.
The two rankings can be fused by reciprocal rank, with keyword search weighted by
KEYWORD_WEIGHT. That weight is chosen on the rulings' dev split only
(`python -m tools.score_hs_rulings --split dev`) and is 0 for hs-bge-small-v1. Every
weight tried, from 0.02 to 1.0, moved the right code down: top 1 is 45.1% with the model
alone, 42.1% at 0.02 and 25.0% at 1.0. So the model ranks, and keyword search explains
each code: its rank and the words the invoice shares with the tariff text. Scores rank
codes; they are not probabilities.
"""

import itertools
from collections import defaultdict
from collections.abc import Mapping, Sequence
from dataclasses import dataclass

from app.hs.keyword import KeywordIndex
from app.hs.semantic import SemanticIndex
from app.hs.text import invoice_words, tariff_words

CANDIDATES = 30  # codes taken from each search before fusing
RRF_K = 60  # the usual constant for reciprocal rank fusion
KEYWORD_WEIGHT = 0.0  # chosen on dev for hs-bge-small-v1; see the module notes


@dataclass(frozen=True, slots=True)
class Suggestion:
    code: str
    model_rank: int | None
    model_score: float | None
    keyword_rank: int | None
    matched_words: tuple[str, ...]
    reason: str


def shared_words(invoice: str, wording: Sequence[str]) -> tuple[str, ...]:
    """Search words the invoice line and the code's wording have in common, invoice order.

    The tariff's hyphenated words also count written as one, so an invoice's "WIFI" meets
    the tariff's "Wi-Fi".
    """
    words = tariff_words(" ".join(wording))
    tariff = {*words, *(first + second for first, second in itertools.pairwise(words))}
    return tuple(dict.fromkeys(word for word in invoice_words(invoice) if word in tariff))


def reason(model_rank: int | None, words: tuple[str, ...]) -> str:
    by_meaning = (
        f"Our model ranks it #{model_rank} by meaning"
        if model_rank
        else f"Our model does not rank it in its top {CANDIDATES}"
    )
    by_words = (
        f"the tariff text shares the words {', '.join(words)}"
        if words
        else "the tariff text shares no words with the invoice, so compare the wording"
    )
    return f"{by_meaning}; {by_words}."


class Suggester:
    def __init__(
        self,
        semantic: SemanticIndex,
        keyword: KeywordIndex,
        wording: Mapping[str, Sequence[str]],
        keyword_weight: float = KEYWORD_WEIGHT,
    ) -> None:
        self._semantic = semantic
        self._keyword = keyword
        self._wording = wording
        self._keyword_weight = keyword_weight

    def suggest_many(self, texts: Sequence[str], limit: int = 3) -> list[list[Suggestion]]:
        """The best `limit` codes for each text, best first."""
        hits = self._semantic.search_many(texts, CANDIDATES)
        return [
            self._fuse(text, line_hits, limit) for text, line_hits in zip(texts, hits, strict=True)
        ]

    def _fuse(self, text: str, hits: list, limit: int) -> list[Suggestion]:
        model_rank = {hit.code: rank for rank, hit in enumerate(hits, start=1)}
        model_score = {hit.code: hit.score for hit in hits}
        keyword_rank = {
            code: rank for rank, code in enumerate(self._keyword.search(text, CANDIDATES), start=1)
        }
        fused: dict[str, float] = defaultdict(float)
        for code, rank in model_rank.items():
            fused[code] += 1 / (RRF_K + rank)
        for code, rank in keyword_rank.items():
            fused[code] += self._keyword_weight / (RRF_K + rank)
        best = sorted(fused, key=lambda code: (-fused[code], code))[:limit]
        suggestions = []
        for code in best:
            words = shared_words(text, self._wording[code])
            suggestions.append(
                Suggestion(
                    code=code,
                    model_rank=model_rank.get(code),
                    model_score=model_score.get(code),
                    keyword_rank=keyword_rank.get(code),
                    matched_words=words,
                    reason=reason(model_rank.get(code), words),
                )
            )
        return suggestions
