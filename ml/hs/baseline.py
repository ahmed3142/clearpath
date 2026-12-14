"""Run the keyword search baseline over the test set and score it.

    uv run python -m hs.baseline

Writes the suggestions to reports/keyword-baseline.predictions.jsonl and the score to
reports/keyword-baseline.json, then prints the table.
"""

import json
from pathlib import Path

from hs.keyword_search import KeywordSearch
from hs.score import TEST_SET, TOP_K, format_table, load_gold, load_predictions, score
from hs.tariff import FISCAL_YEAR, load_tariff

REPORTS = Path(__file__).resolve().parents[1] / "reports"
PREDICTIONS = REPORTS / "keyword-baseline.predictions.jsonl"
REPORT = REPORTS / "keyword-baseline.json"


def main() -> None:
    entries = load_tariff()
    known = {entry.code for entry in entries}
    gold = load_gold(TEST_SET, known)
    engine = KeywordSearch(entries)

    REPORTS.mkdir(exist_ok=True)
    with PREDICTIONS.open("w", encoding="utf-8") as file:
        for item in gold:
            candidates = [
                {"hsCode": c.code, "confidence": c.confidence}
                for c in engine.search(item.text, TOP_K)
            ]
            file.write(json.dumps({"id": item.id, "candidates": candidates}) + "\n")

    report = score(gold, load_predictions(PREDICTIONS, {item.id for item in gold}), known)
    report = {"engine": "keyword search (BM25)", "tariff": FISCAL_YEAR, **report}
    REPORT.write_text(json.dumps(report, indent=1, ensure_ascii=False) + "\n", encoding="utf-8")
    print(format_table(report))


if __name__ == "__main__":
    main()
