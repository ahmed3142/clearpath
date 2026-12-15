import json

import pytest

from tools.score_hs import (
    GoldItem,
    Scored,
    canon,
    load_gold,
    load_predictions,
    rank_of,
    score,
    score_item,
    summarise,
)


def test_canon_strips_dots_and_spaces():
    assert canon("8517.62.30") == "85176230"
    assert canon(" 8517 62 30 ") == "85176230"


def test_rank_of_finds_the_agreed_code_regardless_of_formatting():
    assert rank_of("8517.62.30", ["0101.21.00", "85176230", "3402.31.00"]) == 2


def test_rank_of_is_none_when_the_code_never_appears():
    assert rank_of("8517.62.30", ["0101.21.00", "3402.31.00"]) is None
    assert rank_of("8517.62.30", []) is None


def test_score_item_marks_heading_and_chapter_hits():
    gold = GoldItem(id="E1", code="8517.62.30", sector="electronics")
    near = score_item(gold, ["8517.14.00", "8517.62.30"])
    assert near.rank == 2
    assert near.heading_hit is True
    assert near.chapter_hit is True


def test_score_item_with_a_far_guess_hits_nothing():
    gold = GoldItem(id="E1", code="8517.62.30", sector="electronics")
    far = score_item(gold, ["3402.31.00"])
    assert far.rank is None
    assert far.heading_hit is False
    assert far.chapter_hit is False


def test_score_item_handles_no_prediction():
    gold = GoldItem(id="E1", code="8517.62.30", sector="electronics")
    none = score_item(gold, [])
    assert none.predicted_top is None
    assert none.rank is None
    assert none.heading_hit is False


def test_summarise_counts_top_k_mrr_and_hits():
    rows = [
        Scored(sector="a", rank=1, predicted_top="x", heading_hit=True, chapter_hit=True),
        Scored(sector="a", rank=3, predicted_top="y", heading_hit=False, chapter_hit=True),
        Scored(sector="a", rank=None, predicted_top="z", heading_hit=False, chapter_hit=False),
        Scored(sector="a", rank=None, predicted_top=None, heading_hit=False, chapter_hit=False),
    ]
    out = summarise(rows)
    assert out["products"] == 4
    assert out["withPrediction"] == 3
    assert out["topK"]["1"] == 0.25
    assert out["topK"]["3"] == 0.5
    assert out["mrr"] == round((1 / 1 + 1 / 3) / 4, 3)
    assert out["headingTop1"] == 0.25
    assert out["chapterTop1"] == 0.5


def test_summarise_of_nothing_divides_by_nothing():
    out = summarise([])
    assert out["products"] == 0
    assert out["mrr"] is None
    assert out["topK"]["1"] is None


def test_score_breaks_down_by_sector():
    items = [
        GoldItem(id="E1", code="8517.62.30", sector="electronics"),
        GoldItem(id="C1", code="3402.31.00", sector="chemicals"),
    ]
    predictions = {"E1": ["8517.62.30"], "C1": ["9999.99.99", "3402.31.00"]}
    body = score(items, predictions)
    assert body["overall"]["topK"]["1"] == 0.5
    assert body["bySector"]["electronics"]["topK"]["1"] == 1.0
    assert body["bySector"]["chemicals"]["topK"]["1"] == 0.0
    assert body["bySector"]["chemicals"]["topK"]["3"] == 1.0


def test_score_counts_a_product_with_no_prediction_as_a_miss():
    items = [GoldItem(id="E1", code="8517.62.30", sector="electronics")]
    body = score(items, {})
    assert body["overall"]["withPrediction"] == 0
    assert body["overall"]["topK"]["1"] == 0.0


def test_load_gold_rejects_duplicate_ids(tmp_path):
    path = tmp_path / "items.json"
    path.write_text(
        json.dumps(
            [
                {"id": "T1", "code": "0101.21.00", "sector": "x"},
                {"id": "T1", "code": "0101.29.00", "sector": "x"},
            ]
        )
    )
    with pytest.raises(ValueError, match="appears twice"):
        load_gold(path)


def test_load_gold_requires_an_agreed_code(tmp_path):
    path = tmp_path / "items.json"
    path.write_text(json.dumps([{"id": "T1", "code": "", "sector": "x"}]))
    with pytest.raises(ValueError, match="no agreed code"):
        load_gold(path)


def test_load_predictions_rejects_unknown_products(tmp_path):
    path = tmp_path / "p.json"
    path.write_text('{"T1": ["0101.21.00"], "ZZ": ["0101.21.00"]}')
    with pytest.raises(ValueError, match="unknown products"):
        load_predictions(path, ["T1"])


def test_load_predictions_requires_an_object(tmp_path):
    path = tmp_path / "p.json"
    path.write_text('[["T1", ["x"]]]')
    with pytest.raises(ValueError, match="expected an object"):
        load_predictions(path, ["T1"])


# A predictor bug must stop the run, not quietly score a right answer as a miss.
@pytest.mark.parametrize(
    "value",
    ['"8517.62.30"', "null", '{"code": "8517.62.30"}'],
    ids=["bare string", "null", "object"],
)
def test_load_predictions_requires_a_list_for_each_product(tmp_path, value):
    path = tmp_path / "p.json"
    path.write_text('{"T1": ' + value + "}")
    with pytest.raises(ValueError, match="T1: expected a list of codes"):
        load_predictions(path, ["T1"])


@pytest.mark.parametrize(
    "code", ["8517.62", "", "HS 8517.62.30", "85176230 1", "8517.6230", " 8517.62.30"]
)
def test_load_predictions_rejects_a_guess_that_is_not_an_8_digit_code(tmp_path, code):
    path = tmp_path / "p.json"
    path.write_text(json.dumps({"T1": [code]}))
    with pytest.raises(ValueError, match="not an 8-digit HS code"):
        load_predictions(path, ["T1"])


@pytest.mark.parametrize("guess", ["85176230", '["8517.62.30"]', "null", "true"])
def test_load_predictions_rejects_a_guess_that_is_not_text(tmp_path, guess):
    path = tmp_path / "p.json"
    path.write_text('{"T1": [' + guess + "]}")
    with pytest.raises(ValueError, match="not an 8-digit HS code"):
        load_predictions(path, ["T1"])


def test_load_predictions_rejects_the_same_code_guessed_twice(tmp_path):
    path = tmp_path / "p.json"
    path.write_text('{"T1": ["8517.62.30", "85176230"]}')
    with pytest.raises(ValueError, match="T1: '85176230' is guessed twice"):
        load_predictions(path, ["T1"])


def test_a_duplicate_after_the_tenth_guess_is_still_rejected(tmp_path):
    path = tmp_path / "p.json"
    guesses = [f"0101.{n:02d}.00" for n in range(12)] + ["0101.11.00"]
    path.write_text(json.dumps({"T1": guesses}))
    with pytest.raises(ValueError, match="guessed twice"):
        load_predictions(path, ["T1"])


def test_load_predictions_requires_every_product(tmp_path):
    path = tmp_path / "p.json"
    path.write_text('{"T1": ["0101.21.00"]}')
    with pytest.raises(ValueError, match=r"no entry for 2 products: \['T2', 'T3'\]"):
        load_predictions(path, ["T1", "T2", "T3"])


def test_load_predictions_accepts_dotted_and_plain_codes(tmp_path):
    path = tmp_path / "p.json"
    path.write_text('{"T1": ["8517.62.30", "85176250"], "T2": []}')
    assert load_predictions(path, ["T1", "T2"]) == {"T1": ["8517.62.30", "85176250"], "T2": []}


# Listing every code in the tariff must not count as finding the right one.
def test_guesses_after_the_tenth_do_not_count():
    gold = GoldItem(id="E1", code="8517.62.30", sector="electronics")
    eleventh = [f"0101.{n:02d}.00" for n in range(10)] + ["8517.62.30"]
    assert score_item(gold, eleventh).rank is None
    assert score_item(gold, eleventh[1:]).rank == 10


def test_load_gold_rejects_an_agreed_code_that_is_not_8_digits(tmp_path):
    path = tmp_path / "items.json"
    path.write_text(json.dumps([{"id": "T1", "code": "8517.62", "sector": "x"}]))
    with pytest.raises(ValueError, match=r"T1.*not an 8-digit HS code"):
        load_gold(path)
