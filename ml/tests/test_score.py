import json

import pytest

from hs.score import (
    GoldItem,
    ScoringError,
    Suggestion,
    format_table,
    load_gold,
    load_predictions,
    rank_at,
    score,
)

KNOWN = {"8517.62.30", "8517.62.70", "8517.13.00", "8518.30.00", "0101.21.00"}


def gold(item_id: str, code: str, reviewed: bool = False) -> GoldItem:
    return GoldItem(item_id, "text", code, "drafted", reviewed)


def write(tmp_path, name: str, rows: list) -> object:
    path = tmp_path / name
    path.write_text("\n".join(r if isinstance(r, str) else json.dumps(r) for r in rows) + "\n")
    return path


def gold_row(**overrides) -> dict:
    row = {
        "id": "a",
        "text": "router",
        "hsCode": "8517.62.30",
        "labelSource": "x",
        "reviewed": False,
    }
    return row | overrides


def test_counts_hits_at_every_depth():
    suggestions = [Suggestion("8517.62.70", 0.6), Suggestion("8517.62.30", 0.3)]

    assert rank_at(8, "8517.62.30", suggestions) == 2
    assert rank_at(6, "8517.62.30", suggestions) == 1
    assert rank_at(2, "0101.21.00", suggestions) is None


def test_only_the_first_three_suggestions_count():
    late = [Suggestion(c, 0.1) for c in ("0101.21.00", "8518.30.00", "8517.13.00", "8517.62.30")]

    assert rank_at(8, "8517.62.30", late) is None


def test_scores_a_small_run():
    items = [gold("a", "8517.62.30"), gold("b", "8518.30.00"), gold("c", "8517.13.00", True)]
    predictions = {
        "a": [Suggestion("8517.62.30", 0.9)],
        "b": [Suggestion("8517.62.30", 0.5), Suggestion("8518.30.00", 0.4)],
        # c has no prediction: a miss, not a skip
    }

    report = score(items, predictions, KNOWN)

    assert report["all"]["items"] == 3
    assert report["all"]["top1"]["line"] == pytest.approx(1 / 3, abs=1e-4)
    assert report["all"]["top3"]["line"] == pytest.approx(2 / 3, abs=1e-4)
    assert report["all"]["top1"]["chapter"] == pytest.approx(2 / 3, abs=1e-4)
    assert report["all"]["mrr"] == pytest.approx((1 + 1 / 2) / 3, abs=1e-4)
    assert report["all"]["noPrediction"] == 1
    assert report["reviewed"]["items"] == 1
    assert report["reviewed"]["top3"]["line"] == 0


def test_calibration_compares_confidence_with_accuracy():
    items = [gold("a", "8517.62.30"), gold("b", "8518.30.00")]
    predictions = {"a": [Suggestion("8517.62.30", 0.9)], "b": [Suggestion("8517.62.30", 0.9)]}

    calibration = score(items, predictions, KNOWN)["all"]["calibration"]

    assert calibration["meanTop1Confidence"] == 0.9
    assert calibration["top1Accuracy"] == 0.5
    assert calibration["expectedCalibrationError"] == pytest.approx(0.4)


def test_a_suggestion_outside_the_tariff_is_reported_and_counts_as_wrong():
    report = score([gold("a", "8517.62.30")], {"a": [Suggestion("8517.62.99", 1.0)]}, KNOWN)

    assert report["all"]["suggestionsNotInTariff"] == 1
    assert report["all"]["top3"]["line"] == 0


def test_no_reviewed_items_gives_null_not_zero():
    report = score([gold("a", "8517.62.30")], {}, KNOWN)

    assert report["reviewed"] is None
    assert "none yet" in format_table(report)


def test_loads_a_valid_test_set(tmp_path):
    items = load_gold(write(tmp_path, "gold.jsonl", [gold_row(), "", gold_row(id="b")]), KNOWN)

    assert [i.id for i in items] == ["a", "b"]


@pytest.mark.parametrize(
    ("rows", "message"),
    [
        ([gold_row(), gold_row()], "used twice"),
        ([gold_row(hsCode="85176230")], "not an HS code"),
        ([gold_row(hsCode="9999.99.99")], "not in the tariff"),
        ([{"id": "a"}], "missing text"),
        ([gold_row(reviewed="yes")], "true or false"),
        (["{not json"], "line 1: not valid JSON"),
        (["[1, 2]"], "expected an object"),
        ([], "no test items"),
    ],
)
def test_a_broken_test_set_stops_with_the_reason(tmp_path, rows, message):
    with pytest.raises(ScoringError, match=message):
        load_gold(write(tmp_path, "gold.jsonl", rows), KNOWN)


def test_loads_predictions(tmp_path):
    row = {"id": "a", "candidates": [{"hsCode": "8517.62.30", "confidence": 1}]}

    found = load_predictions(write(tmp_path, "pred.jsonl", [row]), {"a"})

    assert found == {"a": [Suggestion("8517.62.30", 1.0)]}


@pytest.mark.parametrize(
    ("row", "message"),
    [
        ({"id": "zz", "candidates": []}, "not in the test set"),
        ({"id": "a", "candidates": "8517.62.30"}, "must be a list"),
        ({"id": "a", "candidates": [{"hsCode": "8517"}]}, "not an HS code"),
        ({"id": "a", "candidates": ["8517.62.30"]}, "not an HS code"),
        ({"id": "a", "candidates": [{"hsCode": "8517.62.30", "confidence": 2}]}, "0 to 1"),
        ({"id": "a", "candidates": [{"hsCode": "8517.62.30"}]}, "0 to 1"),
        (
            {"id": "a", "candidates": [{"hsCode": "8517.62.30", "confidence": 0.5}] * 2},
            "suggested twice",
        ),
    ],
)
def test_broken_predictions_stop_with_the_reason(tmp_path, row, message):
    with pytest.raises(ScoringError, match=message):
        load_predictions(write(tmp_path, "pred.jsonl", [row]), {"a"})


def test_an_item_predicted_twice_is_refused(tmp_path):
    row = {"id": "a", "candidates": []}

    with pytest.raises(ScoringError, match="predicted twice"):
        load_predictions(write(tmp_path, "pred.jsonl", [row, row]), {"a"})
