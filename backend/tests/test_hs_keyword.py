import pytest

from app.hs.keyword import KeywordIndex, tokenize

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


def test_tokenize_lowercases_and_drops_stopwords_and_short_tokens():
    assert tokenize("Wooden FURNITURE of a kind") == ["wooden", "furniture"]


def test_tokenize_keeps_alphanumeric_words_and_drops_single_characters():
    assert tokenize("WiFi Router 5GHz band") == ["wifi", "router", "5ghz", "band"]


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


def test_search_respects_the_limit(index):
    assert len(index.search("wooden furniture horses data", limit=2)) == 2


def test_empty_index_searches_safely():
    empty = KeywordIndex([])
    assert len(empty) == 0
    assert empty.search("anything") == []
