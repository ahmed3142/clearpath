import pytest

from app.hs.text import ABBREVIATIONS, invoice_words, stem, tariff_words


def test_invoice_words_lowercases_and_drops_numbers_and_stopwords():
    assert invoice_words("LED BULB LIGHT 12W E27, for ceiling use") == [
        "led",
        "bulb",
        "light",
        "12w",
        "e27",
        "ceiling",
        "use",
    ]


def test_single_letters_are_not_words():
    assert invoice_words("TYPE C CABLE W/ X PLUG") == ["cable", "plug"]


@pytest.mark.parametrize(
    ("text", "words"),
    [
        # The bottle cap stays a cap, not "capacity".
        ("28MM PCO CAP", ["28mm", "pco", "cap"]),
        # The baby's bed stays a cot, not "cotton".
        ("BABY COT", ["baby", "cot"]),
        # The yoga mat stays a mat, not "material".
        ("YOGA MAT", ["yoga", "mat"]),
        ("HAIR COMB", ["hair", "comb"]),
        ("FAB LAB KIT", ["fab", "lab", "kit"]),
    ],
)
def test_invoice_short_forms_are_not_expanded(text, words):
    assert invoice_words(text) == words


def test_no_invoice_word_is_ever_rewritten_as_an_abbreviation():
    assert invoice_words(" ".join(ABBREVIATIONS)) == [stem(short) for short in ABBREVIATIONS]


def test_tariff_words_expand_the_tariffs_own_abbreviations():
    assert tariff_words("Com.Sin.Cot.Yarn") == ["combed", "single", "cotton", "yarn"]
    assert tariff_words("Recond. Motor Cars") == ["reconditioned", "motor", "car"]
    assert tariff_words("Refrigerators, cap. > 500 l") == ["refrigerator", "capacity"]


def test_only_whole_short_forms_are_expanded():
    # "caps" is a plural noun in the tariff, not the short form "cap".
    assert tariff_words("Caps and lids") == ["cap", "lid"]


def test_exclusion_words_are_not_search_terms_on_either_side():
    text = "Spectacles (Excl. Sunglasses), Nes"
    assert tariff_words(text) == ["spectacle", "sunglass"]
    assert invoice_words(text) == ["spectacle", "sunglass"]


def test_both_sides_strip_plurals_the_same_way():
    assert invoice_words("TYRES BATTERIES") == tariff_words("Tyre battery")


@pytest.mark.parametrize(
    ("word", "stemmed"),
    [
        ("tyres", "tyre"),
        ("batteries", "battery"),
        ("boxes", "box"),
        ("glasses", "glass"),
        ("brushes", "brush"),
        ("watches", "watch"),
        ("glass", "glass"),
        ("bus", "bus"),
        ("chassis", "chassis"),
        ("gas", "gas"),
        ("ties", "tie"),
        ("bag", "bag"),
    ],
)
def test_stem_strips_plurals_only(word, stemmed):
    assert stem(word) == stemmed


def test_text_with_no_words_gives_nothing():
    assert invoice_words("12 / 220-240 , 2.5") == []
    assert tariff_words("") == []
