import pytest

from hsmodel.metrics import ranking_scores


def test_scores_the_subheading_and_the_heading_at_each_cut_off():
    ranked = [
        ["8517.62", "8517.69", "8471.80"],  # right first
        ["8517.69", "8517.62", "8471.80"],  # right second, heading right first
        ["8471.80", "8471.50", "8517.62"],  # right third, heading second
        ["0101.21", "0102.21", "0103.10"],  # missed
    ]
    gold = ["8517.62", "8517.62", "8517.62", "8517.62"]

    scores = ranking_scores(ranked, gold)

    assert scores["n"] == 4
    assert scores["subheading"] == {"top1": 0.25, "top3": 0.75, "top10": 0.75}
    assert scores["heading"] == {"top1": 0.5, "top3": 0.75, "top10": 0.75}
    assert scores["mrr10"] == pytest.approx((1 + 1 / 2 + 1 / 3 + 0) / 4)


def test_only_the_first_ten_guesses_count():
    ranked = [[f"0101.{n:02d}" for n in range(11)] + ["8517.62"]]

    scores = ranking_scores(ranked, ["8517.62"])

    assert scores["subheading"]["top10"] == 0
    assert scores["mrr10"] == 0


def test_refuses_lists_of_different_lengths_or_no_queries():
    with pytest.raises(ValueError, match="same length"):
        ranking_scores([["8517.62"]], [])
    with pytest.raises(ValueError, match="no queries"):
        ranking_scores([], [])
