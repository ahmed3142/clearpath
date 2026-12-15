"""Keyword search baseline: BM25 over the tariff's own words.

    uv run python -m hs.keyword_search "LED BULB LIGHT 12W E27 A60 6500K"

Each 8-digit line is scored on three texts, each with its own BM25 statistics, and the
three scores are added with these weights:

  line        the line's own description                          1.0
  subheading  every description under the same 6 digits          0.5
  heading     every description under the same 4 digits          0.25

The wider texts help the many lines whose own description is short ("Other",
"Lithium-ion"). There is no learning and no tuning on the test set: this is the floor
the retrieval engine has to beat.

The confidence is each suggestion's share of the summed score of the suggestions
returned. It is not calibrated; the scoring script reports how far off it is.
"""

import argparse
import math
from collections import Counter, defaultdict
from dataclasses import dataclass

from hs.tariff import TariffEntry, load_tariff
from hs.text import tokens

K1 = 1.2
B = 0.75
FIELD_WEIGHTS = {"line": 1.0, "subheading": 0.5, "heading": 0.25}


@dataclass(frozen=True, slots=True)
class Candidate:
    code: str
    description: str
    score: float
    confidence: float


class Bm25:
    """BM25 over a list of documents, each a list of words."""

    def __init__(self, documents: list[list[str]]) -> None:
        self.term_counts = [Counter(doc) for doc in documents]
        self.lengths = [len(doc) for doc in documents]
        self.average_length = sum(self.lengths) / len(documents) if documents else 0.0
        frequency = Counter(word for counts in self.term_counts for word in counts)
        total = len(documents)
        self.idf = {
            word: math.log(1 + (total - seen + 0.5) / (seen + 0.5))
            for word, seen in frequency.items()
        }
        self.postings: dict[str, list[int]] = defaultdict(list)
        for index, counts in enumerate(self.term_counts):
            for word in counts:
                self.postings[word].append(index)

    def scores(self, query: list[str]) -> dict[int, float]:
        found: dict[int, float] = defaultdict(float)
        for word in dict.fromkeys(query):
            for index in self.postings.get(word, ()):
                count = self.term_counts[index][word]
                norm = 1 - B + B * self.lengths[index] / self.average_length
                found[index] += self.idf[word] * count * (K1 + 1) / (count + K1 * norm)
        return found


class KeywordSearch:
    def __init__(self, entries: list[TariffEntry]) -> None:
        if not entries:
            raise ValueError("The tariff is empty")
        self.entries = entries
        self.fields: dict[str, tuple[Bm25, list[int]]] = {
            "line": (Bm25([tokens(e.description) for e in entries]), list(range(len(entries))))
        }
        for name, group_of in (("subheading", "subheading"), ("heading", "heading")):
            groups: dict[str, list[str]] = defaultdict(list)
            for entry in entries:
                groups[getattr(entry, group_of)].extend(tokens(entry.description))
            keys = list(groups)
            position = {key: i for i, key in enumerate(keys)}
            line_to_group = [position[getattr(e, group_of)] for e in entries]
            self.fields[name] = (Bm25([groups[k] for k in keys]), line_to_group)

    def search(self, text: str, top: int = 3) -> list[Candidate]:
        """The best `top` tariff lines for an invoice description, best first."""
        query = tokens(text)
        if not query:
            return []
        totals: dict[int, float] = defaultdict(float)
        for name, (index, line_to_group) in self.fields.items():
            group_scores = index.scores(query)
            if not group_scores:
                continue
            weight = FIELD_WEIGHTS[name]
            for line, group in enumerate(line_to_group):
                if group in group_scores:
                    totals[line] += weight * group_scores[group]
        ranked = sorted(totals.items(), key=lambda item: (-item[1], self.entries[item[0]].code))
        best = ranked[:top]
        total = sum(score for _, score in best)
        return [
            Candidate(
                code=self.entries[line].code,
                description=self.entries[line].description,
                score=round(score, 4),
                confidence=round(score / total, 4),
            )
            for line, score in best
        ]


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument("text", help="an invoice line, in quotes")
    parser.add_argument("--top", type=int, default=3)
    args = parser.parse_args()
    for rank, found in enumerate(KeywordSearch(load_tariff()).search(args.text, args.top), 1):
        print(f"{rank}. {found.code}  {found.confidence:6.1%}  {found.description}")


if __name__ == "__main__":
    main()
