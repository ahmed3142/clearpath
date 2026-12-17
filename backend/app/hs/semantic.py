"""Search the tariff by meaning: rank the 6-digit subheadings, then the lines inside them.

Our model was trained to match a product to a subheading, so it first picks the closest
subheadings. Inside those it ranks each 8-digit line by a blend of its subheading's score
and its own wording's score.

Only the first step is measured: the US rulings we test on stop at 6 digits, and the last
two digits are Bangladesh's own. The choice between sibling lines is untested. Our model
puts "WIFI ROUTER AX3000" under 8517.62.50 ("Wi-Fi/Wimax LAN card and access point")
ahead of 8517.62.30, the line that names routers. The agent sees both in the top three.
"""

from collections.abc import Sequence
from dataclasses import dataclass

import numpy as np

from app.hs.encoder import QUERY_PREFIX, Encoder

SUBHEADINGS_SEARCHED = 10
SUBHEADING_WEIGHT = 0.5  # the line's own wording counts for the rest


@dataclass(frozen=True, slots=True)
class SemanticHit:
    code: str
    score: float
    subheading_rank: int


@dataclass(frozen=True)
class Vectors:
    """Unit-length vectors for every tariff line and every subheading, in matching order."""

    codes: tuple[str, ...]
    code_vectors: np.ndarray
    subheadings: tuple[str, ...]
    subheading_vectors: np.ndarray

    def __post_init__(self) -> None:
        if self.code_vectors.shape[0] != len(self.codes):
            raise ValueError("one vector per tariff line is needed")
        if self.subheading_vectors.shape[0] != len(self.subheadings):
            raise ValueError("one vector per subheading is needed")
        if self.code_vectors.shape[1] != self.subheading_vectors.shape[1]:
            raise ValueError("line and subheading vectors differ in length")
        missing = {code[:7] for code in self.codes} - set(self.subheadings)
        if missing:
            raise ValueError(f"no vector for subheading(s) {sorted(missing)[:5]}")


class SemanticIndex:
    def __init__(self, encoder: Encoder, vectors: Vectors) -> None:
        self._encoder = encoder
        self._vectors = vectors
        position = {subheading: index for index, subheading in enumerate(vectors.subheadings)}
        members: dict[int, list[int]] = {}
        for index, code in enumerate(vectors.codes):
            members.setdefault(position[code[:7]], []).append(index)
        self._members = members

    def search_many(self, texts: Sequence[str], limit: int = 10) -> list[list[SemanticHit]]:
        """The best tariff lines for each text, best first."""
        if not texts:
            return []
        queries = self._encoder.encode([QUERY_PREFIX + text for text in texts])
        subheading_scores = queries @ self._vectors.subheading_vectors.T
        code_scores = queries @ self._vectors.code_vectors.T
        return [
            self._rank(subheading_scores[row], code_scores[row], limit) for row in range(len(texts))
        ]

    def _rank(
        self, subheading_scores: np.ndarray, code_scores: np.ndarray, limit: int
    ) -> list[SemanticHit]:
        best = np.argsort(-subheading_scores, kind="stable")[:SUBHEADINGS_SEARCHED]
        hits = [
            SemanticHit(
                code=self._vectors.codes[code],
                score=float(
                    SUBHEADING_WEIGHT * subheading_scores[subheading]
                    + (1 - SUBHEADING_WEIGHT) * code_scores[code]
                ),
                subheading_rank=rank,
            )
            for rank, subheading in enumerate(best, start=1)
            for code in self._members.get(int(subheading), ())
        ]
        hits.sort(key=lambda hit: (-hit.score, hit.code))
        return hits[:limit]
