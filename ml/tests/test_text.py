import pytest

from hs.text import stem, tokens


def test_lowercases_and_drops_numbers_and_stopwords():
    assert tokens("LED BULB LIGHT 12W E27, for ceiling use") == [
        "led",
        "bulb",
        "light",
        "12w",
        "e27",
        "ceiling",
        "use",
    ]


def test_expands_the_tariffs_own_abbreviations():
    assert tokens("Com.Sin.Cot.Yarn") == ["combed", "single", "cotton", "yarn"]
    assert tokens("Recond. Motor Cars") == ["reconditioned", "motor", "car"]


def test_exclusion_words_are_not_search_terms():
    assert tokens("Spectacles (Excl. Sunglasses), Nes") == ["spectacle", "sunglass"]


@pytest.mark.parametrize(
    ("word", "stemmed"),
    [
        ("tyres", "tyre"),
        ("batteries", "battery"),
        ("boxes", "box"),
        ("glass", "glass"),
        ("bus", "bus"),
        ("chassis", "chassis"),
        ("gas", "gas"),
    ],
)
def test_strips_plurals_only(word, stemmed):
    assert stem(word) == stemmed


def test_text_with_no_words_gives_nothing():
    assert tokens("12 / 220-240 , 2.5") == []
