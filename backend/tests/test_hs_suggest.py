from app.hs.keyword import KeywordIndex
from app.hs.suggest import CANDIDATES, Suggester, reason, shared_words
from tests.hs_fakes import WORDING, fake_index

SHORT = {
    "8517.13.00": "Smartphones",
    "8517.62.30": "Modem, router",
    "8517.62.90": "Other",
    "8539.52.00": "LED lamps",
    "5205.11.00": "Cotton yarn single",
}


def suggester(keyword_weight: float = 1.0) -> Suggester:
    return Suggester(
        semantic=fake_index(),
        keyword=KeywordIndex(SHORT.items()),
        wording=WORDING,
        keyword_weight=keyword_weight,
    )


def test_a_code_both_searches_rank_first_comes_first_with_its_evidence():
    [top, *rest] = suggester().suggest_many(["Dual band wifi router"])[0]

    assert top.code == "8517.62.30"
    assert top.model_rank == 1
    assert top.keyword_rank == 1
    assert top.matched_words == ("wifi", "router")
    assert top.model_score is not None
    assert "ranks it #1" in top.reason
    assert "wifi, router" in top.reason
    assert len(rest) == 2


def test_limit_and_order_hold_for_several_lines():
    results = suggester().suggest_many(["LED lamp", "cotton yarn", "smartphone"], limit=1)

    assert [line[0].code for line in results] == ["8539.52.00", "5205.11.00", "8517.13.00"]


def test_without_keyword_weight_the_model_order_stands():
    model_only = suggester(keyword_weight=0).suggest_many(["Dual band wifi router"], limit=5)[0]

    assert [s.model_rank for s in model_only] == sorted(s.model_rank for s in model_only)


def test_shared_words_follow_the_invoice_and_skip_repeats():
    assert shared_words("router ROUTER wifi box", ["Modem; router; wifi"]) == ("router", "wifi")
    assert shared_words("teapot", ["Modem; router"]) == ()


def test_a_word_the_tariff_hyphenates_still_counts_as_shared():
    assert shared_words("WIFI ROUTER", ["Wi-Fi/Wimax LAN card and access point"]) == ("wifi",)
    assert shared_words("Wi-Fi card", ["Wi-Fi/Wimax LAN card"]) == ("wi", "fi", "card")


def test_reasons_say_plainly_what_each_search_found():
    assert reason(2, ("led", "lamp")) == (
        "Our model ranks it #2 by meaning; the tariff text shares the words led, lamp."
    )
    assert reason(None, ()) == (
        f"Our model does not rank it in its top {CANDIDATES}; "
        "the tariff text shares no words with the invoice, so compare the wording."
    )
