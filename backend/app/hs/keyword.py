"""A plain keyword search over the tariff: the baseline for finding an HS code.

No training and no model. It ranks tariff lines by how many words they share with a product
description, using BM25 (the standard lexical ranking). Each line is scored on three texts,
each with its own BM25 statistics, and the three scores are added with these weights:

  line        the line's own description                          1.0
  subheading  every description under the same 6 digits           0.5
  heading     every description under the same 4 digits           0.25

The wider texts help the many lines whose own description is short ("Other", "Lithium-ion").
Supplier descriptions are terse and share few words with the legal text, so this is still
weak: it is the "before" the AI search is measured against with tools.score_hs. BM25 runs at
its usual settings and each wider text counts half the one before; neither was tuned on any
test set.
"""

import math
from collections import Counter, defaultdict
from collections.abc import Iterable, Sequence
from dataclasses import dataclass

from app.hs.text import invoice_words, tariff_words

# BM25 term-saturation and length-normalisation knobs, at their usual defaults.
K1 = 1.2
B = 0.75
# (how many leading code digits a group shares, weight). 8 digits is the line on its own.
FIELDS = ((8, 1.0), (6, 0.5), (4, 0.25))


class Bm25:
    """BM25 over a list of documents, each a list of words."""

    def __init__(self, documents: Sequence[Sequence[str]]) -> None:
        counts = [Counter(document) for document in documents]
        self._lengths = [len(document) for document in documents]
        self._average_length = sum(self._lengths) / len(documents) if documents else 0.0
        self._postings: dict[str, list[tuple[int, int]]] = defaultdict(list)
        for index, document in enumerate(counts):
            for word, count in document.items():
                self._postings[word].append((index, count))
        total = len(documents)
        self._idf = {
            word: math.log(1 + (total - len(posting) + 0.5) / (len(posting) + 0.5))
            for word, posting in self._postings.items()
        }

    def scores(self, query: Iterable[str]) -> dict[int, float]:
        """Each document that shares a word with the query, and its score."""
        found: dict[int, float] = defaultdict(float)
        for word in dict.fromkeys(query):
            for index, count in self._postings.get(word, ()):
                norm = 1 - B + B * self._lengths[index] / self._average_length
                found[index] += self._idf[word] * count * (K1 + 1) / (count + K1 * norm)
        return found


@dataclass(frozen=True, slots=True)
class Field:
    """One text every line is scored on: its own wording, or that of the group it sits in."""

    weight: float
    bm25: Bm25
    # For each group (BM25 document), the positions of the tariff lines in it.
    members: tuple[tuple[int, ...], ...]


def build_field(
    codes: Sequence[str], words: Sequence[list[str]], digits: int, weight: float
) -> Field:
    """Group the lines whose codes share their first `digits` digits, and index each group."""
    groups: dict[str, list[int]] = defaultdict(list)
    for line, code in enumerate(codes):
        groups[code.replace(".", "")[:digits]].append(line)
    members = tuple(tuple(lines) for lines in groups.values())
    documents = [[word for line in lines for word in words[line]] for lines in members]
    return Field(weight=weight, bm25=Bm25(documents), members=members)


class KeywordIndex:
    """Weighted BM25 over (code, wording) tariff lines, built once and queried many times."""

    def __init__(self, documents: Iterable[tuple[str, str]]) -> None:
        lines = list(documents)
        self._codes = [code for code, _ in lines]
        words = [tariff_words(text) for _, text in lines]
        self._fields = tuple(
            build_field(self._codes, words, digits, weight) for digits, weight in FIELDS
        )

    def __len__(self) -> int:
        return len(self._codes)

    def search(self, text: str, limit: int = 10) -> list[str]:
        """The codes whose wording best matches the text, best first (at most `limit`)."""
        query = invoice_words(text)
        totals: dict[int, float] = defaultdict(float)
        for field in self._fields:
            for group, score in field.bm25.scores(query).items():
                for line in field.members[group]:
                    totals[line] += field.weight * score
        ranked = sorted(totals.items(), key=lambda item: (-item[1], self._codes[item[0]]))
        return [self._codes[line] for line, _ in ranked[:limit]]
