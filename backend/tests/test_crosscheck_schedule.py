from decimal import Decimal

from tools.crosscheck_schedule import (
    chapter_links,
    codes_in,
    compare,
    compare_duty,
    read_duties,
    with_unlisted,
)

INDEX = """
<li><a href="https://nbr.gov.bd/uploads/tariff_schedule/Chapter_11.pdf" target='_blank'>Chapter-01</a></li>
<li><a href="https://nbr.gov.bd/uploads/tariff_schedule/Chapter_851.pdf" target='_blank'>Chapter-85</a></li>
<li><a href="/somewhere/else.html">Chapter-02</a></li>
"""  # noqa: E501


def test_finds_each_chapters_pdf_by_its_label_not_its_file_name():
    assert chapter_links(INDEX) == {
        "01": "https://nbr.gov.bd/uploads/tariff_schedule/Chapter_11.pdf",
        "85": "https://nbr.gov.bd/uploads/tariff_schedule/Chapter_851.pdf",
    }


def test_takes_only_full_codes_from_the_right_chapter():
    text = "8517.62.30 --- Modem; router u 10%\nsee 8471.49 and 9405.11.00, item 18517.62.301"

    assert codes_in(text, "85") == {"8517.62.30"}


def test_compare_separates_match_difference_and_missing_source():
    live = {"01": {"0101.21.00"}, "84": {"8471.49.10"}, "38": {"3801.10.00"}}
    schedule = {"01": {"0101.21.00"}, "84": {"8471.49.00"}, "38": set()}

    report = compare(live, schedule, {"38": "HTTP Error 522"})

    assert report["identicalChapters"] == ["01"]
    assert report["notChecked"] == {"38": "HTTP Error 522"}
    assert report["differences"] == {
        "84": {"onlyInLiveTariff": ["8471.49.10"], "onlyInSchedule": ["8471.49.00"]}
    }


SCHEDULE = """
8517.62.30   --- Modem; Ethernet interface card; network
switch; hub; router                        u    10%   Free
0101.21.00   -- Pure-bred                  u    Free  Free
1701.12.00   -- Beet sugar                 kg   BDT 3000 per MT Free
2404.12.10   --- Non-refillable Vape  l  BDT 25.00
Per ml  Free
8471.41.00   -- Comprising in the same housing
"""


def test_reads_percentages_free_and_fixed_amounts():
    assert read_duties(SCHEDULE, "85") == {"8517.62.30": Decimal("10")}
    assert read_duties(SCHEDULE, "01") == {"0101.21.00": Decimal("0")}
    assert read_duties(SCHEDULE, "17") == {"1701.12.00": "BDT 3000 per MT"}
    assert read_duties(SCHEDULE, "24") == {"2404.12.10": "BDT 25.00 per ml"}


def test_a_duty_it_cannot_read_is_reported_not_assumed():
    assert read_duties(SCHEDULE, "84") == {"8471.41.00": None}


def test_compare_duty_sorts_codes_by_what_was_found():
    live = {c: Decimal(v) for c, v in {"a": "10", "b": "15", "c": "25", "d": "5", "e": "1"}.items()}
    official = {"a": Decimal(10), "b": Decimal(25), "c": "BDT 25.00 per ml", "d": Decimal(3)}

    report = compare_duty(live, official | {"e": None, "not-live": Decimal(1)})

    assert report["same"] == 1
    assert report["liveIsLower"] == {"b": "15 against 25"}
    assert report["liveIsHigher"] == {"d": "5 against 3"}
    assert report["fixedAmounts"] == {"c": "BDT 25.00 per ml"}
    assert report["unreadable"] == ["e"]


def test_a_pdf_with_no_codes_gives_nothing_instead_of_crashing():
    assert read_duties("Chapter 77\nReserved", "77") == {}


def test_adds_a_file_nbr_left_off_its_list_but_never_replaces_nbrs_own_link():
    nbr = {"62": "https://nbr.gov.bd/62.pdf", "64": "https://nbr.gov.bd/64.pdf"}

    links = with_unlisted(nbr, "2026-27")

    assert links["63"] == "https://nbr.gov.bd/uploads/tariff_schedule/Chapter_63.pdf"
    assert links["62"] == nbr["62"]
    assert with_unlisted({"63": "https://nbr.gov.bd/new-63.pdf"}, "2026-27") == {
        "63": "https://nbr.gov.bd/new-63.pdf"
    }
    assert with_unlisted(nbr, "2027-28") == nbr
