"""Training rows: each product with its subheading's text and one close wrong answer."""

import random
import re
from collections.abc import Iterable

from hsmodel.rulings import Ruling

WORD = re.compile(r"[a-z0-9]+")


def normalise(text: str) -> str:
    """Lowercase words and numbers, one space apart."""
    return " ".join(WORD.findall(text.lower()))


def unique_rulings(rulings: list[Ruling]) -> tuple[list[Ruling], int]:
    """One ruling per product text; texts ruled into different subheadings are dropped.

    Returns the kept rulings, in their first order, and how many were dropped.
    """
    subheadings: dict[str, set[str]] = {}
    for ruling in rulings:
        subheadings.setdefault(normalise(ruling.product), set()).add(ruling.subheading)
    kept: list[Ruling] = []
    seen: set[str] = set()
    for ruling in rulings:
        key = normalise(ruling.product)
        if len(subheadings[key]) == 1 and key not in seen:
            kept.append(ruling)
            seen.add(key)
    return kept, len(rulings) - len(kept)


def _words(text: str) -> frozenset[str]:
    return frozenset(normalise(text).split())


def drop_overlap(
    rulings: list[Ruling], others: Iterable[str], threshold: float
) -> tuple[list[Ruling], int]:
    """Rulings whose words overlap no other text by `threshold` or more (Jaccard).

    Keeps evaluation and held-out products out of training, even when the wording
    differs a little. Returns the kept rulings and how many were dropped.
    """
    other_words = [words for words in map(_words, others) if words]
    index: dict[str, list[int]] = {}
    for number, words in enumerate(other_words):
        for word in words:
            index.setdefault(word, []).append(number)
    kept: list[Ruling] = []
    for ruling in rulings:
        words = _words(ruling.product)
        candidates = {number for word in words for number in index.get(word, ())}
        if not any(
            len(words & other_words[n]) / len(words | other_words[n]) >= threshold
            for n in candidates
        ):
            kept.append(ruling)
    return kept, len(rulings) - len(kept)


def hard_negative(subheading: str, subheadings: list[str], rng: random.Random) -> str:
    """A wrong subheading close to the right one: same heading, else same chapter."""
    others = [code for code in subheadings if code != subheading]
    for width in (4, 2):
        close = [code for code in others if code[:width] == subheading[:width]]
        if close:
            return rng.choice(close)
    return rng.choice(others)


def training_rows(
    rulings: list[Ruling], texts: dict[str, str], rng: random.Random
) -> tuple[list[dict[str, str]], int]:
    """anchor / positive / negative rows, and how many rulings had no subheading text.

    The columns are in the order the loss reads them: the product, its subheading's
    text, then a sibling's text.
    """
    subheadings = list(texts)
    rows: list[dict[str, str]] = []
    unknown = 0
    for ruling in rulings:
        if ruling.subheading not in texts:
            unknown += 1
            continue
        negative = hard_negative(ruling.subheading, subheadings, rng)
        rows.append(
            {
                "anchor": ruling.product,
                "positive": texts[ruling.subheading],
                "negative": texts[negative],
            }
        )
    return rows, unknown
