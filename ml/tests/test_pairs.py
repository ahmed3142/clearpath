import random

from hsmodel.pairs import drop_overlap, hard_negative, normalise, training_rows, unique_rulings
from hsmodel.rulings import Ruling

TEXTS = {
    "8517.62": "Machines for reception: Router; Other",
    "8517.69": "Other apparatus: Other",
    "8517.13": "Smartphones",
    "8539.52": "LED lamps",
    "8541.41": "Light-emitting diodes",
    "0101.21": "Pure-bred horses",
}


def test_normalise_keeps_lowercase_words_and_numbers():
    assert normalise("  Wi-Fi 6 Router, 3x3 MIMO!  ") == "wi fi 6 router 3x3 mimo"


def test_the_same_product_twice_is_kept_once_and_a_conflicting_one_is_dropped():
    rulings = [
        Ruling("Wireless router", "8517.62"),
        Ruling("WIRELESS ROUTER.", "8517.62"),
        Ruling("Steel bracket", "7326.90"),
        Ruling("steel bracket", "8302.42"),
        Ruling("LED lamp", "8539.52"),
    ]

    kept, dropped = unique_rulings(rulings)

    assert kept == [Ruling("Wireless router", "8517.62"), Ruling("LED lamp", "8539.52")]
    assert dropped == 3  # one repeat, and both sides of the conflict


def test_drops_training_products_that_match_or_nearly_match_another_set():
    rulings = [
        Ruling("Dual band wireless router with four antennas", "8517.62"),
        Ruling("LED lamp E27 9W", "8539.52"),
        Ruling("Pure-bred breeding horse", "0101.21"),
    ]
    others = ["dual-band WIRELESS router with 4 antennas", "LED LAMP E27 9W"]

    kept, dropped = drop_overlap(rulings, others, threshold=0.6)

    assert kept == [Ruling("Pure-bred breeding horse", "0101.21")]
    assert dropped == 2


def test_nothing_is_dropped_when_there_is_nothing_to_compare_with():
    rulings = [Ruling("Router", "8517.62")]

    assert drop_overlap(rulings, [], threshold=0.6) == (rulings, 0)
    assert drop_overlap(rulings, ["!!!"], threshold=0.6) == (rulings, 0)


def test_a_hard_negative_is_a_sibling_in_the_same_heading_when_there_is_one():
    rng = random.Random(1)

    negatives = {hard_negative("8517.62", list(TEXTS), rng) for _ in range(20)}

    assert negatives <= {"8517.69", "8517.13"}


def test_a_hard_negative_falls_back_to_the_chapter_then_to_anything():
    rng = random.Random(1)
    subheadings = ["8539.52", "8541.41", "0101.21"]

    assert hard_negative("8539.52", subheadings, rng) == "8541.41"
    assert hard_negative("0101.21", subheadings, rng) in {"8539.52", "8541.41"}


def test_training_rows_pair_each_product_with_its_text_and_a_sibling():
    rulings = [Ruling("Wireless router", "8517.62"), Ruling("Steel bracket", "7326.90")]

    rows, unknown = training_rows(rulings, TEXTS, random.Random(1))

    assert len(rows) == 1
    assert rows[0]["anchor"] == "Wireless router"
    assert rows[0]["positive"] == TEXTS["8517.62"]
    assert rows[0]["negative"] in {TEXTS["8517.69"], TEXTS["8517.13"]}
    assert list(rows[0]) == ["anchor", "positive", "negative"]
    assert unknown == 1
