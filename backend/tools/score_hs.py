"""Score HS-code predictions against the human-labelled test set.

    uv run python -m tools.score_hs \
        --test test-set/items.json --predictions reports/hs-predictions.json

The test set gives one agreed code for each product. A predictor — the keyword baseline now,
the AI model later — writes a ranked list of candidate codes per product. This measures how
often the agreed code lands near the top of that list, overall and by sector, and writes the
full result to reports/hs-scoring.json.

The test answers are private and never live in this repo, so pass their path with --test. The
predictions file is JSON: {"<product id>": ["<hs code>", ...]}, best guess first. Only the first
10 guesses count, so listing every code in the tariff cannot pass for finding the right one. A
file that leaves out a product, or holds anything other than a list of 8-digit codes for it,
stops the run, because a predictor bug must never show up as a quiet miss. A predictor with no
guess for a product writes an empty list.
"""

import argparse
import json
import re
from collections import defaultdict
from collections.abc import Iterable, Sequence
from dataclasses import dataclass
from datetime import UTC, datetime
from pathlib import Path

REPORT = Path(__file__).parent.parent / "reports" / "hs-scoring.json"
# How far down the ranked list we still count the agreed code as "found".
TOP_K = (1, 3, 5, 10)
# Guesses after this many are ignored.
MAX_GUESSES = max(TOP_K)
# An 8-digit code, dotted (8517.62.30) or plain (85176230).
HS_CODE = re.compile(r"[0-9]{8}|[0-9]{4}\.[0-9]{2}\.[0-9]{2}")


@dataclass(frozen=True, slots=True)
class GoldItem:
    """One product from the test set and its single agreed HS code."""

    id: str
    code: str
    sector: str


@dataclass(frozen=True, slots=True)
class Scored:
    """How one predictor's ranked list did on one product."""

    sector: str
    rank: int | None  # 1-based position of the agreed code, or None if it never appears
    predicted_top: str | None  # the predictor's first guess, or None if it had none
    heading_hit: bool  # the first guess shares the agreed code's 4-digit heading
    chapter_hit: bool  # the first guess shares the agreed code's 2-digit chapter


def canon(code: str) -> str:
    """An HS code as digits only, so "8517.62.30" and "85176230" compare equal."""
    return re.sub(r"\D", "", code)


def is_hs_code(value: object) -> bool:
    """True for an 8-digit HS code, dotted or plain."""
    return isinstance(value, str) and HS_CODE.fullmatch(value) is not None


def rank_of(gold_code: str, predicted: Sequence[str]) -> int | None:
    """Where the agreed code sits in the first MAX_GUESSES guesses (1-based), or None."""
    target = canon(gold_code)
    for position, code in enumerate(predicted[:MAX_GUESSES], start=1):
        if canon(code) == target:
            return position
    return None


def score_item(gold: GoldItem, predicted: Sequence[str]) -> Scored:
    top = predicted[0] if predicted else None
    top_digits = canon(top) if top is not None else ""
    gold_digits = canon(gold.code)
    return Scored(
        sector=gold.sector,
        rank=rank_of(gold.code, predicted),
        predicted_top=top,
        heading_hit=top_digits[:4] == gold_digits[:4] and top is not None,
        chapter_hit=top_digits[:2] == gold_digits[:2] and top is not None,
    )


def _share(count: int, total: int) -> float | None:
    """A rounded fraction, or None when there is nothing to divide by."""
    return round(count / total, 3) if total else None


def summarise(scored: Sequence[Scored]) -> dict[str, object]:
    total = len(scored)
    ranks = [s.rank for s in scored if s.rank is not None]
    return {
        "products": total,
        "withPrediction": sum(s.predicted_top is not None for s in scored),
        "topK": {str(k): _share(sum(r <= k for r in ranks), total) for k in TOP_K},
        "mrr": round(sum(1 / r for r in ranks) / total, 3) if total else None,
        "headingTop1": _share(sum(s.heading_hit for s in scored), total),
        "chapterTop1": _share(sum(s.chapter_hit for s in scored), total),
    }


def score(items: Sequence[GoldItem], predictions: dict[str, list[str]]) -> dict[str, object]:
    """Grade every product, then roll the results up overall and by sector."""
    scored = {item.id: score_item(item, predictions.get(item.id, [])) for item in items}
    by_sector: dict[str, list[Scored]] = defaultdict(list)
    for item in items:
        by_sector[item.sector].append(scored[item.id])
    return {
        "overall": summarise(list(scored.values())),
        "bySector": {sector: summarise(rows) for sector, rows in sorted(by_sector.items())},
    }


def load_gold(path: Path) -> list[GoldItem]:
    items: list[GoldItem] = []
    seen: set[str] = set()
    for entry in json.loads(path.read_text(encoding="utf-8")):
        item_id = str(entry["id"])
        if item_id in seen:
            raise ValueError(f"{path.name}: product {item_id} appears twice")
        seen.add(item_id)
        code = str(entry.get("code") or "").strip()
        if not code:
            raise ValueError(f"{path.name}: product {item_id} has no agreed code yet")
        if not is_hs_code(code):
            raise ValueError(f"{path.name}: product {item_id}: {code!r} is not an 8-digit HS code")
        items.append(GoldItem(id=item_id, code=code, sector=str(entry.get("sector") or "unsorted")))
    return items


def load_predictions(path: Path, known_ids: Iterable[str]) -> dict[str, list[str]]:
    raw = json.loads(path.read_text(encoding="utf-8"))
    if not isinstance(raw, dict):
        raise ValueError(f"{path.name}: expected an object of product id to list of codes")
    known = list(known_ids)
    unknown = sorted(set(raw) - set(known))
    if unknown:
        raise ValueError(f"{path.name}: predictions for unknown products: {unknown}")
    missing = sorted(set(known) - set(raw))
    if missing:
        raise ValueError(
            f"{path.name}: no entry for {len(missing)} products: {missing[:10]}"
            " (write an empty list for a product with no guess)"
        )
    return {pid: _checked_guesses(path.name, pid, codes) for pid, codes in raw.items()}


def _checked_guesses(source: str, product_id: str, codes: object) -> list[str]:
    """One product's guesses, or a ValueError that names the product and the problem."""
    if not isinstance(codes, list):
        kind = "null" if codes is None else type(codes).__name__
        raise ValueError(f"{source}: product {product_id}: expected a list of codes, got {kind}")
    seen: set[str] = set()
    for code in codes:
        if not is_hs_code(code):
            raise ValueError(f"{source}: product {product_id}: {code!r} is not an 8-digit HS code")
        if canon(code) in seen:
            raise ValueError(f"{source}: product {product_id}: {code!r} is guessed twice")
        seen.add(canon(code))
    return list(codes)


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument(
        "--test",
        type=Path,
        default=Path("test-set/items.json"),
        help="the labelled test set (private; kept out of this repo)",
    )
    parser.add_argument(
        "--predictions",
        type=Path,
        default=Path("reports/hs-predictions.json"),
        help="a predictor's ranked codes per product",
    )
    parser.add_argument("--label", default=None, help="a name for the predictor in the report")
    parser.add_argument("--report", type=Path, default=REPORT)
    args = parser.parse_args()

    items = load_gold(args.test)
    predictions = load_predictions(args.predictions, (item.id for item in items))
    body = score(items, predictions)

    report = {
        "scoredAt": datetime.now(UTC).isoformat(timespec="seconds"),
        "predictor": args.label or args.predictions.stem,
        "testSet": args.test.name,
        **body,
    }
    args.report.parent.mkdir(exist_ok=True)
    args.report.write_text(json.dumps(report, indent=1) + "\n", encoding="utf-8")

    overall = body["overall"]
    top = overall["topK"]
    print(f"{overall['withPrediction']} of {overall['products']} products had a prediction")
    print(f"top-1 {top['1']}  top-3 {top['3']}  top-5 {top['5']}  MRR {overall['mrr']}")
    print(f"full report: {args.report}")


if __name__ == "__main__":
    main()
