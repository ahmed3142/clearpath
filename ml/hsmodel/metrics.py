"""How often the right subheading, and its heading, is among the first few guesses."""

CUTOFFS = (1, 3, 10)
MAX_GUESSES = 10


def _rank(guesses: list[str], right: str) -> int | None:
    """1-based place of the right answer among the first guesses, if it is there."""
    for place, guess in enumerate(guesses[:MAX_GUESSES], start=1):
        if guess == right:
            return place
    return None


def _headings(guesses: list[str]) -> list[str]:
    return list(dict.fromkeys(guess[:4] for guess in guesses[:MAX_GUESSES]))


def ranking_scores(ranked: list[list[str]], gold: list[str]) -> dict:
    """Top-1/3/10 for subheadings (6 digits) and headings (4 digits), and MRR@10."""
    if len(ranked) != len(gold):
        raise ValueError("ranked and gold must be the same length")
    if not gold:
        raise ValueError("no queries to score")
    places = [_rank(guesses, right) for guesses, right in zip(ranked, gold, strict=True)]
    heading_places = [
        _rank(_headings(guesses), right[:4]) for guesses, right in zip(ranked, gold, strict=True)
    ]

    def share(found: list[int | None], cutoff: int) -> float:
        return sum(1 for place in found if place is not None and place <= cutoff) / len(gold)

    return {
        "n": len(gold),
        "subheading": {f"top{k}": share(places, k) for k in CUTOFFS},
        "heading": {f"top{k}": share(heading_places, k) for k in CUTOFFS},
        "mrr10": sum(1 / place for place in places if place is not None) / len(gold),
    }
