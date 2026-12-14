"""Run the keyword baseline over the test set and write its ranked guesses for scoring.

    uv run python -m tools.hs_baseline --test test-set/items.json

Builds a plain keyword index from the current tariff, searches it with each product's
description, and writes reports/hs-predictions.json: {"<product id>": ["<hs code>", ...]},
best guess first. Feed that to tools.score_hs for the baseline numbers.

The test set is private, so pass its path with --test. Only each product's id and
description are read here; the agreed code is never looked at.
"""

import argparse
import json
from pathlib import Path

from app.hs.keyword import KeywordIndex
from app.tariff.store import get_tariff

PREDICTIONS = Path(__file__).parent.parent / "reports" / "hs-predictions.json"
TOP_N = 10


def build_index() -> KeywordIndex:
    """A keyword index over every line of the current tariff, by its published wording."""
    return KeywordIndex((line.code, line.description) for line in get_tariff().lines)


def read_products(path: Path) -> list[tuple[str, str]]:
    """(id, description) for each test product. The agreed code is deliberately not read."""
    return [
        (str(entry["id"]), str(entry.get("desc") or ""))
        for entry in json.loads(path.read_text(encoding="utf-8"))
    ]


def predict(
    index: KeywordIndex, products: list[tuple[str, str]], top_n: int = TOP_N
) -> dict[str, list[str]]:
    return {
        product_id: index.search(description, limit=top_n) for product_id, description in products
    }


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument(
        "--test",
        type=Path,
        default=Path("test-set/items.json"),
        help="the test set (private; kept out of this repo)",
    )
    parser.add_argument("--out", type=Path, default=PREDICTIONS)
    parser.add_argument("--top", type=int, default=TOP_N)
    args = parser.parse_args()

    index = build_index()
    products = read_products(args.test)
    predictions = predict(index, products, args.top)

    args.out.parent.mkdir(exist_ok=True)
    args.out.write_text(json.dumps(predictions, indent=1) + "\n", encoding="utf-8")

    matched = sum(bool(codes) for codes in predictions.values())
    print(f"indexed {len(index)} tariff lines")
    print(f"{matched} of {len(products)} products got at least one keyword match")
    print(f"predictions: {args.out}")


if __name__ == "__main__":
    main()
