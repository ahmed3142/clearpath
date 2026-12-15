import pytest

from app.hs.keyword import KeywordIndex

DOCS = [
    ("8517.62.30", "Machines for the reception, conversion and transmission of voice or data"),
    ("0101.21.00", "Pure-bred breeding animals of horses"),
    ("0101.29.00", "Other horses"),
    ("9403.30.00", "Wooden furniture of a kind used in offices"),
    ("9403.60.00", "Other wooden furniture"),
]


@pytest.fixture(scope="module")
def index() -> KeywordIndex:
    return KeywordIndex(DOCS)


def test_index_holds_every_document(index):
    assert len(index) == len(DOCS)


def test_search_finds_the_obvious_match_first(index):
    assert index.search("wooden furniture offices")[0] == "9403.30.00"


def test_search_ranks_a_line_with_an_extra_matching_word_above_a_plainer_one(index):
    # Both share "wooden furniture"; only 9403.30.00 also carries "offices".
    ranked = index.search("wooden furniture offices")
    assert ranked.index("9403.30.00") < ranked.index("9403.60.00")


def test_search_matches_a_single_distinctive_word(index):
    assert index.search("live horses")[0].startswith("0101")


def test_search_returns_nothing_when_no_word_matches(index):
    assert index.search("aircraft turbine") == []


def test_search_returns_nothing_for_an_all_stopword_query(index):
    assert index.search("of the other") == []


def test_search_returns_nothing_for_a_query_of_numbers(index):
    assert index.search("12 / 220-240") == []


def test_search_respects_the_limit(index):
    assert len(index.search("wooden furniture horses data", limit=2)) == 2


def test_empty_index_searches_safely():
    empty = KeywordIndex([])
    assert len(empty) == 0
    assert empty.search("anything") == []


def test_an_index_of_wordless_lines_searches_safely():
    assert KeywordIndex([("0101.29.00", "Other"), ("0102.29.00", "12")]).search("horses") == []


def test_ties_are_broken_by_code_so_runs_repeat():
    index = KeywordIndex([("0102.00.00", "Widget"), ("0101.00.00", "Widget")])
    assert index.search("widget") == ["0101.00.00", "0102.00.00"]


# Invoice short forms: the tariff's abbreviations must not leak into invoice text.


def test_a_bottle_cap_is_not_read_as_capacity():
    index = KeywordIndex(
        [
            ("3923.50.00", "Stoppers, lids, caps and other closures"),
            ("8418.21.00", "Refrigerators, household type, cap. > 500 l"),
        ]
    )
    assert index.search("28MM PCO CAP") == ["3923.50.00"]


def test_a_baby_cot_is_not_read_as_cotton():
    index = KeywordIndex(
        [
            ("9403.70.00", "Baby cots of plastics"),
            ("5205.23.00", "Com.Sin.Cot.Yarn"),
        ]
    )
    assert index.search("BABY COT") == ["9403.70.00"]


def test_a_yoga_mat_is_not_read_as_material():
    index = KeywordIndex(
        [
            ("4016.91.00", "Floor coverings and mats of vulcanised rubber"),
            ("5903.10.10", "Fusing interlining of tex.mat. for stiffening cuffs"),
        ]
    )
    assert index.search("YOGA MAT") == ["4016.91.00"]


def test_the_tariffs_own_short_forms_are_found_by_their_full_words():
    index = KeywordIndex(
        [
            ("5205.23.00", "Com.Sin.Cot.Yarn"),
            ("5402.11.00", "Nylon yarn"),
        ]
    )
    assert index.search("cotton") == ["5205.23.00"]
    assert index.search("combed single cotton yarn")[0] == "5205.23.00"


def test_plural_and_singular_find_each_other():
    index = KeywordIndex(
        [
            ("4011.10.00", "New pneumatic tyres of rubber"),
            ("8507.60.00", "Lithium-ion batteries"),
        ]
    )
    assert index.search("TYRE 175/70R13") == ["4011.10.00"]
    assert index.search("LITHIUM BATTERY PACK") == ["8507.60.00"]


# Field weighting: a line's own words count most, then its subheading's, then its heading's.

FAMILY = [
    ("0101.21.00", "Pure-bred breeding horses"),
    ("0101.29.00", "Other"),
    ("0101.30.00", "Asses"),
    ("0102.21.00", "Pure-bred breeding cattle"),
]


def test_lines_rank_by_how_close_the_matching_words_are():
    # Own words, then the same subheading (0101.29), then the same heading only (0101.30).
    assert KeywordIndex(FAMILY).search("horses") == ["0101.21.00", "0101.29.00", "0101.30.00"]


def test_a_line_described_only_as_other_is_reached_through_its_subheading():
    index = KeywordIndex(
        [
            ("8504.40.10", "Static converters for computers"),
            ("8504.40.90", "Other"),
            ("8471.30.00", "Portable computers"),
        ]
    )
    ranked = index.search("static converter")
    assert ranked[:2] == ["8504.40.10", "8504.40.90"]
    assert "8471.30.00" not in ranked


def test_plain_and_dotted_codes_group_the_same_way():
    plain = KeywordIndex([(code.replace(".", ""), text) for code, text in FAMILY])
    assert plain.search("horses") == ["01012100", "01012900", "01013000"]
