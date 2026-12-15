import pytest

from hs.keyword_search import KeywordSearch
from hs.tariff import TariffEntry, load_tariff


@pytest.fixture(scope="module")
def engine() -> KeywordSearch:
    return KeywordSearch(load_tariff())


def test_finds_a_line_whose_words_match(engine):
    found = engine.search("Smartphones")

    assert found[0].code == "8517.13.00"


def test_returns_three_ranked_suggestions_whose_confidence_adds_up(engine):
    found = engine.search("LED BULB LIGHT 12W E27 A60 6500K")

    assert len(found) == 3
    assert [c.score for c in found] == sorted((c.score for c in found), reverse=True)
    assert sum(c.confidence for c in found) == pytest.approx(1, abs=0.001)


def test_heading_words_reach_a_line_described_only_as_other(engine):
    # 8504.40.90 is just "Other"; its words come from the rest of heading 85.04.
    codes = [c.code for c in engine.search("static converter", top=40)]

    assert "8504.40.90" in codes


def test_no_searchable_words_means_no_suggestion(engine):
    assert engine.search("12 / 220-240") == []
    assert engine.search("zzzqqq") == []


def test_ties_are_broken_by_code_so_runs_repeat():
    entries = [TariffEntry("0102.00.00", "Widget"), TariffEntry("0101.00.00", "Widget")]

    assert [c.code for c in KeywordSearch(entries).search("widget")] == ["0101.00.00", "0102.00.00"]


def test_an_empty_tariff_is_refused():
    with pytest.raises(ValueError, match="empty"):
        KeywordSearch([])
