"""Score an HS engine's top 3 suggestions against a labelled test set.

    uv run python -m hs.score --pred reports/keyword-baseline.predictions.jsonl

The test set (data/hs-testset.jsonl) has one invoice line per row:
  {"id": "...", "text": "...", "hsCode": "8517.62.30", "labelSource": "...", "reviewed": false}

Predictions have one row per test item, best suggestion first:
  {"id": "...", "candidates": [{"hsCode": "8517.62.30", "confidence": 0.71}, ...]}

Hits are counted at four depths, because a wrong last digit and a wrong chapter are very
different mistakes: the full 8-digit line, the 6-digit subheading, the 4-digit heading
and the 2-digit chapter. An item with no prediction counts as a miss, never as skipped.
"""

import argparse
import json
from dataclasses import dataclass
from pathlib import Path

from hs.tariff import HS_CODE, digits, load_tariff

ML = Path(__file__).resolve().parents[1]
TEST_SET = ML / "data" / "hs-testset.jsonl"
TOP_K = 3
LEVELS = (8, 6, 4, 2)
LEVEL_NAMES = {8: "line", 6: "subheading", 4: "heading", 2: "chapter"}
CALIBRATION_BINS = 5


class ScoringError(ValueError):
    """The test set or the predictions cannot be scored. The message says where and why."""


@dataclass(frozen=True, slots=True)
class GoldItem:
    id: str
    text: str
    hs_code: str
    label_source: str
    reviewed: bool


@dataclass(frozen=True, slots=True)
class Suggestion:
    hs_code: str
    confidence: float


def read_jsonl(path: Path) -> list[tuple[int, dict]]:
    rows = []
    for number, line in enumerate(path.read_text(encoding="utf-8").splitlines(), start=1):
        if not line.strip():
            continue
        try:
            row = json.loads(line)
        except json.JSONDecodeError as error:
            raise ScoringError(
                f"{path.name} line {number}: not valid JSON ({error.msg})"
            ) from error
        if not isinstance(row, dict):
            raise ScoringError(f"{path.name} line {number}: expected an object")
        rows.append((number, row))
    return rows


def check_code(code: object, where: str) -> str:
    if not isinstance(code, str) or not HS_CODE.fullmatch(code):
        raise ScoringError(f"{where}: {code!r} is not an HS code like 8517.62.30")
    return code


def load_gold(path: Path, known_codes: set[str]) -> list[GoldItem]:
    items: list[GoldItem] = []
    seen: set[str] = set()
    for number, row in read_jsonl(path):
        where = f"{path.name} line {number}"
        missing = [k for k in ("id", "text", "hsCode", "labelSource", "reviewed") if k not in row]
        if missing:
            raise ScoringError(f"{where}: missing {', '.join(missing)}")
        if row["id"] in seen:
            raise ScoringError(f"{where}: id {row['id']!r} is used twice")
        code = check_code(row["hsCode"], where)
        if code not in known_codes:
            raise ScoringError(f"{where}: {code} is not in the tariff")
        if not isinstance(row["reviewed"], bool):
            raise ScoringError(f"{where}: reviewed must be true or false")
        seen.add(row["id"])
        items.append(GoldItem(row["id"], row["text"], code, row["labelSource"], row["reviewed"]))
    if not items:
        raise ScoringError(f"{path.name}: no test items")
    return items


def load_predictions(path: Path, gold_ids: set[str]) -> dict[str, list[Suggestion]]:
    found: dict[str, list[Suggestion]] = {}
    for number, row in read_jsonl(path):
        where = f"{path.name} line {number}"
        item_id = row.get("id")
        if item_id not in gold_ids:
            raise ScoringError(f"{where}: id {item_id!r} is not in the test set")
        if item_id in found:
            raise ScoringError(f"{where}: id {item_id!r} is predicted twice")
        candidates = row.get("candidates")
        if not isinstance(candidates, list):
            raise ScoringError(f"{where}: candidates must be a list")
        suggestions = []
        for candidate in candidates:
            code = check_code(
                candidate.get("hsCode") if isinstance(candidate, dict) else None, where
            )
            confidence = candidate.get("confidence")
            if not isinstance(confidence, int | float) or not 0 <= confidence <= 1:
                raise ScoringError(f"{where}: confidence for {code} must be from 0 to 1")
            if any(s.hs_code == code for s in suggestions):
                raise ScoringError(f"{where}: {code} is suggested twice")
            suggestions.append(Suggestion(code, float(confidence)))
        found[item_id] = suggestions
    return found


def rank_at(level: int, gold: str, suggestions: list[Suggestion]) -> int | None:
    """1-based position of the first top-3 suggestion that agrees to `level` digits."""
    target = digits(gold)[:level]
    for position, suggestion in enumerate(suggestions[:TOP_K], start=1):
        if digits(suggestion.hs_code)[:level] == target:
            return position
    return None


def score_item(item: GoldItem, suggestions: list[Suggestion] | None, known: set[str]) -> dict:
    top = (suggestions or [])[:TOP_K]
    return {
        "id": item.id,
        "text": item.text,
        "gold": item.hs_code,
        "reviewed": item.reviewed,
        "predicted": suggestions is not None,
        "top3": [s.hs_code for s in top],
        "top1Confidence": top[0].confidence if top else None,
        "rank": {LEVEL_NAMES[level]: rank_at(level, item.hs_code, top) for level in LEVELS},
        "notInTariff": [s.hs_code for s in top if s.hs_code not in known],
    }


def calibration(items: list[dict]) -> dict | None:
    """How well the top-1 confidence matches how often the top-1 is right."""
    scored = [(i["top1Confidence"], i["rank"]["line"] == 1) for i in items if i["top3"]]
    if not scored:
        return None
    error = 0.0
    for b in range(CALIBRATION_BINS):
        low, high = b / CALIBRATION_BINS, (b + 1) / CALIBRATION_BINS
        last = b == CALIBRATION_BINS - 1
        members = [(c, hit) for c, hit in scored if low <= c < high or (last and c == 1)]
        if members:
            mean_confidence = sum(c for c, _ in members) / len(members)
            accuracy = sum(hit for _, hit in members) / len(members)
            error += len(members) / len(scored) * abs(mean_confidence - accuracy)
    return {
        "meanTop1Confidence": round(sum(c for c, _ in scored) / len(scored), 4),
        "top1Accuracy": round(sum(hit for _, hit in scored) / len(scored), 4),
        "expectedCalibrationError": round(error, 4),
    }


def summarise(items: list[dict]) -> dict | None:
    if not items:
        return None
    n = len(items)

    def share(count: int) -> float:
        return round(count / n, 4)

    return {
        "items": n,
        "top1": {
            LEVEL_NAMES[lv]: share(sum(i["rank"][LEVEL_NAMES[lv]] == 1 for i in items))
            for lv in LEVELS
        },
        "top3": {
            LEVEL_NAMES[lv]: share(sum(i["rank"][LEVEL_NAMES[lv]] is not None for i in items))
            for lv in LEVELS
        },
        "mrr": round(sum(1 / i["rank"]["line"] for i in items if i["rank"]["line"]) / n, 4),
        "noPrediction": sum(not i["predicted"] for i in items),
        "noSuggestion": sum(i["predicted"] and not i["top3"] for i in items),
        "suggestionsNotInTariff": sum(len(i["notInTariff"]) for i in items),
        "calibration": calibration(items),
    }


def score(gold: list[GoldItem], predictions: dict[str, list[Suggestion]], known: set[str]) -> dict:
    items = [score_item(item, predictions.get(item.id), known) for item in gold]
    return {
        "all": summarise(items),
        # Only labels a team member has checked. Until then this is null.
        "reviewed": summarise([i for i in items if i["reviewed"]]),
        "items": items,
    }


def format_table(report: dict) -> str:
    rows = ["| Items | Depth | Top-1 | Top-3 |", "|---|---|---|---|"]
    for name, summary in (("all", report["all"]), ("reviewed", report["reviewed"])):
        if summary is None:
            rows.append(f"| {name}: none yet | | | |")
            continue
        for depth in LEVEL_NAMES.values():
            top1, top3 = summary["top1"][depth], summary["top3"][depth]
            rows.append(f"| {name} ({summary['items']}) | {depth} | {top1:.1%} | {top3:.1%} |")
    return "\n".join(rows)


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument("--gold", type=Path, default=TEST_SET)
    parser.add_argument("--pred", type=Path, required=True)
    parser.add_argument("--out", type=Path, help="write the full report here as JSON")
    args = parser.parse_args()

    known = {entry.code for entry in load_tariff()}
    gold = load_gold(args.gold, known)
    report = score(gold, load_predictions(args.pred, {item.id for item in gold}), known)
    if args.out:
        args.out.write_text(json.dumps(report, indent=1, ensure_ascii=False) + "\n")
    print(format_table(report))


if __name__ == "__main__":
    main()
