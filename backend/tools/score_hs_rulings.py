"""Score HS search on the US rulings' dev or test split, at 6 digits.

    uv run python -m tools.score_hs_rulings --split dev
    uv run python -m tools.score_hs_rulings --split dev --model <other model.onnx>

Needs ml/data/ from `python -m hsmodel.prepare`. Compares keyword search, our model
alone, and the two fused at several keyword weights. The weight the app uses is chosen
on dev only; test is for reporting the chosen setting once. With --model, another export
is scored the way the app would run it, its vectors built in memory (a minute or two).

The model's rankings hold at most CANDIDATES codes. Where those span fewer than 10
subheadings, its top 10 is a lower bound.
"""

import argparse
import json
import sys
from collections.abc import Callable, Sequence
from pathlib import Path

from app.hs.encoder import OnnxEncoder
from app.hs.keyword import KeywordIndex
from app.hs.semantic import SemanticIndex
from app.hs.suggest import CANDIDATES, Suggester
from app.hs.vectors import load_vectors, load_wording
from app.tariff.store import get_tariff
from tools.build_hs_index import build_vectors

sys.path.insert(0, str(Path(__file__).resolve().parents[2] / "ml"))
from hsmodel.metrics import ranking_scores  # ml/ is on the path just above

ML = Path(__file__).resolve().parents[2] / "ml"

WEIGHTS = (0.0, 0.02, 0.05, 0.1, 0.25, 1.0)
DEPTH = 200  # codes read from each ranking before cutting to 10 subheadings

Ranker = Callable[[Sequence[str]], list[list[str]]]


def by_subheading(codes: Sequence[str]) -> list[str]:
    """The 6-digit subheadings in the order their first code appears, at most 10."""
    return list(dict.fromkeys(code[:7] for code in codes))[:10]


def score(rows: list[dict], ranker: Ranker) -> dict:
    ranked = ranker([row["query"] for row in rows])
    return ranking_scores(
        [by_subheading(codes) for codes in ranked], [r["subheading"] for r in rows]
    )


def rankers(semantic: SemanticIndex, keyword: KeywordIndex, wording: dict) -> dict[str, Ranker]:
    out: dict[str, Ranker] = {
        "keyword": lambda texts: [keyword.search(text, DEPTH) for text in texts],
    }
    for weight in WEIGHTS:
        fused = Suggester(semantic, keyword, wording, keyword_weight=weight)
        out[f"model + keyword x{weight}"] = lambda texts, fused=fused: [
            [s.code for s in line] for line in fused.suggest_many(texts, CANDIDATES)
        ]
    return out


def main(argv: list[str] | None = None) -> None:
    parser = argparse.ArgumentParser(description=__doc__.split("\n\n")[0])
    parser.add_argument("--split", choices=("dev", "test"), default="dev")
    parser.add_argument("--data", type=Path, default=ML / "data")
    parser.add_argument("--model", type=Path, help="score this model.onnx instead of the app's")
    args = parser.parse_args(argv)
    rows = [json.loads(line) for line in (args.data / f"{args.split}.jsonl").open()]
    keyword = KeywordIndex((line.code, line.description) for line in get_tariff().lines)
    wording = load_wording()
    if args.model:
        encoder = OnnxEncoder(args.model)
        vectors = build_vectors(encoder, wording)
    else:
        encoder, vectors = OnnxEncoder(), load_vectors()
    for name, ranker in rankers(SemanticIndex(encoder, vectors), keyword, wording).items():
        result = score(rows, ranker)
        sub = result["subheading"]
        print(
            f"{args.split} {name:22} top1 {sub['top1']:.3f} top3 {sub['top3']:.3f} "
            f"top10 {sub['top10']:.3f} mrr10 {result['mrr10']:.3f}"
        )


if __name__ == "__main__":
    main()
