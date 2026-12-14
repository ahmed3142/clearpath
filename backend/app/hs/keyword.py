"""A plain keyword search over the tariff: the baseline for finding an HS code.

No training and no model. It ranks tariff lines by how well their official wording shares
words with a product description, using BM25 (the standard lexical ranking). Supplier
descriptions are terse and full of short forms that share no words with the legal text, so
this is deliberately weak: it is the "before" the AI search is measured against with
tools.score_hs, not the finished product.
"""

import math
import re
from collections import Counter, defaultdict
from collections.abc import Iterable

# BM25 term-saturation and length-normalisation knobs, at their usual defaults.
K1 = 1.5
B = 0.75
# Words too common in the tariff to tell one line from another.
_COMMON_WORDS = (
    "a an and or of for the to in on with within without other others nes etc not "
    "whether being used kind form"
)
STOPWORDS = frozenset(_COMMON_WORDS.split())
TOKEN = re.compile(r"[a-z0-9]+")


def tokenize(text: str) -> list[str]:
    """Lower-cased words of two or more characters, minus the common stop words."""
    return [word for word in TOKEN.findall(text.lower()) if len(word) > 1 and word not in STOPWORDS]


class KeywordIndex:
    """BM25 over (code, wording) tariff lines, built once and queried many times."""

    def __init__(self, documents: Iterable[tuple[str, str]]) -> None:
        self._codes: list[str] = []
        self._lengths: list[int] = []
        self._postings: dict[str, list[tuple[int, int]]] = defaultdict(list)
        for code, text in documents:
            terms = Counter(tokenize(text))
            index = len(self._codes)
            self._codes.append(code)
            self._lengths.append(sum(terms.values()))
            for term, count in terms.items():
                self._postings[term].append((index, count))
        self._count = len(self._codes)
        self._avg_len = sum(self._lengths) / self._count if self._count else 0.0
        self._idf = {
            term: math.log(1 + (self._count - len(posting) + 0.5) / (len(posting) + 0.5))
            for term, posting in self._postings.items()
        }

    def __len__(self) -> int:
        return self._count

    def search(self, text: str, limit: int = 10) -> list[str]:
        """The codes whose wording best matches the text, best first (at most `limit`)."""
        if not self._avg_len:
            return []
        scores: dict[int, float] = defaultdict(float)
        for term in dict.fromkeys(tokenize(text)):
            posting = self._postings.get(term)
            if not posting:
                continue
            idf = self._idf[term]
            for doc, count in posting:
                length_norm = 1 - B + B * self._lengths[doc] / self._avg_len
                scores[doc] += idf * count * (K1 + 1) / (count + K1 * length_norm)
        ranked = sorted(scores.items(), key=lambda item: (-item[1], self._codes[item[0]]))
        return [self._codes[doc] for doc, _ in ranked[:limit]]
