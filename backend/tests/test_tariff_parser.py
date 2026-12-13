"""Reading the Operative Tariff page, and refusing to guess when it looks wrong."""

from decimal import Decimal
from pathlib import Path

import pytest

from tools.tariff_parser import TariffFormatError, build_snapshot, parse_page

PAGE = (Path(__file__).parent / "fixtures" / "operative_tariff_page.html").read_text()


HEADER = ("HS Code", "Description", "CD", "SD", "VAT", "AIT", "RD", "AT")


def row(code: str, *rates: str, description: str = "Thing", header=HEADER) -> str:
    head = "".join(f"<th>{h}</th>" for h in header)
    link = f'<a href="/trade_info/duty_calculator?hscode={code}">For Total Tax Incidence</a>'
    cells = "".join(f"<td>{c}</td>" for c in (code, description, *rates, link))
    return f"<table><tr>{head}</tr><tr>{cells}</tr></table>"


def test_reads_codes_text_and_rates_in_column_order():
    lactose = parse_page(PAGE)[1]

    assert lactose.code == "1702.11.00"
    assert lactose.description == "Lactose & Lactose Syrup Cont.By Weight>=99% Lactose"
    r = lactose.published
    assert (r.cd, r.sd, r.vat, r.ait, r.rd, r.at) == tuple(
        Decimal(v) for v in ("25", "0", "15", "5", "5", "7.5")
    )


def test_ignores_the_page_furniture():
    assert [line.code for line in parse_page(PAGE)] == ["1701.99.00", "1702.11.00"]


def test_taka_per_tonne_is_never_treated_as_a_percentage():
    sugar, lactose = parse_page(PAGE)

    assert "4000" in sugar.manual_reason
    assert lactose.manual_reason is None


@pytest.mark.parametrize(
    ("rates", "tax"),
    [
        (("3000", "0", "15", "0", "15", "7.5"), "CD"),  # cane sugar
        (("0", "0", "1800", "600", "0", "7.5"), "VAT"),  # iron scrap
        (("0", "0", "15", "600", "20", "7.5"), "AIT"),  # steel billets
        (("8", "0", "15", "5", "0", "7.5"), "CD"),  # not one of NBR's customs duty slabs
        (("10", "2", "15", "5", "0", "7.5"), "SD"),  # not one of NBR's supplementary slabs
    ],
)
def test_flags_rates_outside_the_published_slabs(rates, tax):
    line = parse_page(row("17011200", *rates))[0]

    assert line.manual_reason is not None
    assert tax in line.manual_reason


@pytest.mark.parametrize("sd", ["0", "45", "350", "500"])
def test_high_but_official_supplementary_duty_stays_automatic(sd):
    assert parse_page(row("24022000", "25", sd, "15", "5", "5", "7.5"))[0].manual_reason is None


def test_manual_reason_reads_like_a_sentence():
    line = parse_page(row("72041000", "0", "0", "1800", "600", "0", "7.5"))[0]

    assert line.manual_reason.startswith("VAT 1800 and AIT 600 are not")


@pytest.mark.parametrize("code", ["8517.62.30", "8517 6230", "85176231*", "851762310"])
def test_stops_when_a_row_would_be_dropped_silently(code):
    page = PAGE + row(code, "10", "0", "0", "2", "0", "7.5")

    with pytest.raises(TariffFormatError, match=r"3 tariff rows.*only 2"):
        parse_page(page)


def test_stops_when_the_columns_change_order():
    swapped = ("HS Code", "Description", "CD", "SD", "VAT", "RD", "AIT", "AT")

    with pytest.raises(TariffFormatError, match="columns"):
        parse_page(row("85176230", "10", "0", "0", "5", "2", "7.5", header=swapped))


@pytest.mark.parametrize(
    "page",
    [
        row("85176230", "10"),
        row("85176230", "10", "0", "n/a", "2", "0", "7.5"),
        row("85176230", "10", "0", "-5", "2", "0", "7.5"),
        row("85176230", "10", "0", "0", "2", "0", "7.5", description=""),
    ],
)
def test_stops_on_a_row_it_does_not_understand(page):
    with pytest.raises(TariffFormatError, match="85176230"):
        parse_page(page)


def test_snapshot_keeps_each_chapter_to_itself_and_sorts_codes():
    stray = row("98010021", "6", "0", "0", "5", "0", "7.5")
    pages = {"17": PAGE + stray, "85": row("85176230", "10", "0", "0", "2", "0", "7.5") + PAGE}

    snapshot = build_snapshot(pages)

    assert [line.code for line in snapshot] == ["1701.99.00", "1702.11.00", "8517.62.30"]


def test_snapshot_fails_if_a_chapter_came_back_empty():
    with pytest.raises(TariffFormatError, match="chapter 39"):
        build_snapshot({"17": PAGE, "39": "<html>Service unavailable</html>"})


def test_snapshot_fails_on_conflicting_duplicates():
    twice = row("17021100", "25", "0", "15", "5", "5", "7.5") + row(
        "17021100", "10", "0", "15", "5", "5", "7.5"
    )
    with pytest.raises(TariffFormatError, match=r"1702\.11\.00"):
        build_snapshot({"17": twice})
