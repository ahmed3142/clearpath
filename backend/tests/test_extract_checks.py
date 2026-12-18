"""Sums and gaps are flagged, and nothing is ever changed."""

from decimal import Decimal

import pytest

from app.extract.checks import check
from app.extract.document import Document, load
from app.extract.local import LocalReader
from app.extract.locate import Place, Places, locate
from app.extract.schema import RawHeader, RawInvoice, RawLine, Unread
from app.extract.words import Word
from tests.extract_sample import invoice, page_of

DOCUMENT = load(invoice())
READ = LocalReader().read(DOCUMENT).invoice


def changed(line: int | None = None, **values) -> RawInvoice:
    """The sample invoice with some values of its header, or of one line, replaced."""
    if line is None:
        return READ.model_copy(update={"header": READ.header.model_copy(update=values)})
    lines = [
        item.model_copy(update=values) if index == line else item
        for index, item in enumerate(READ.lines, start=1)
    ]
    return READ.model_copy(update={"lines": tuple(lines)})


def everything_found(invoice_read: RawInvoice) -> Places:
    """Places that hold every field, for tests about something else."""
    fields = {*RawHeader.model_fields, *RawLine.model_fields}
    place = Place(DOCUMENT.pages[0], 1, Word("", 0, 0, 1, 1))
    found = dict.fromkeys(fields, place)
    return Places(found, [found] * len(invoice_read.lines))


def codes(invoice_read: RawInvoice) -> list[tuple[str, int | None, str | None]]:
    issues = check(invoice_read, everything_found(invoice_read))
    return [(issue.code, issue.line_no, issue.field) for issue in issues]


def test_a_sound_invoice_has_no_issues():
    assert check(READ, locate(DOCUMENT, READ)) == []


def test_a_line_that_does_not_multiply_out():
    wrong = changed(line=1, line_value_usd=Decimal("9250.02"))
    assert codes(wrong)[0] == ("line-sum", 1, "line_value_usd")
    message = check(wrong, everything_found(wrong))[0].message
    assert message == "Line 1: 500 x 18.50 is 9,250.00, but the document says 9,250.02."

    assert codes(changed(line=1, line_value_usd=Decimal("9250.01"))) == []  # rounding


def test_a_fob_total_that_does_not_add_up():
    assert codes(changed(fob_total_usd=Decimal("20490.00"), cif_total_usd=None)) == [
        ("fob-sum", None, "fob_total_usd")
    ]
    # Three lines, each rounded by up to half a cent.
    assert codes(changed(fob_total_usd=Decimal("20940.015"), cif_total_usd=None)) == []
    assert codes(changed(fob_total_usd=Decimal("20940.02"), cif_total_usd=None)) != []


def test_a_cif_total_that_does_not_add_up():
    assert codes(changed(cif_total_usd=Decimal("22152.80"))) == [("cif-sum", None, "cif_total_usd")]


def test_a_cif_total_that_cannot_be_checked():
    assert codes(changed(insurance_usd=None)) == [("missing-field", None, "insurance_usd")]


def test_missing_values_are_flagged_and_not_added_up():
    assert codes(changed(line=2, line_value_usd=None)) == [("missing-field", 2, "line_value_usd")]
    assert codes(changed(number=None, freight_usd=None, cif_total_usd=None)) == [
        ("missing-field", None, "number")
    ]


def test_a_value_in_the_wrong_form_is_flagged_once():
    odd = (
        Unread(field="date"),
        Unread(line_no=2, field="quantity"),
        Unread(line_no=2, field="cartons"),
    )
    blank = changed(line=2, quantity=None).model_copy(update={"unread": odd})
    blank = blank.model_copy(update={"header": blank.header.model_copy(update={"date": None})})
    issues = check(blank, everything_found(blank))

    assert [(i.code, i.severity, i.line_no, i.field) for i in issues] == [
        ("missing-field", "error", 2, "quantity"),
        ("missing-field", "warning", None, "date"),
        ("missing-field", "warning", 2, "cartons"),
    ]
    assert issues[0].message == (
        "Line 2: the quantity was read as something that is not a plain number, so it was left "
        "blank. Fill it in from the document."
    )
    assert "not a clear date" in issues[1].message


def test_more_net_than_gross_weight_is_flagged():
    swapped = changed(line=1, net_kg=Decimal(120), gross_kg=Decimal(100))
    issues = check(swapped, everything_found(swapped))
    (issue,) = [issue for issue in issues if issue.code != "missing-field"]
    assert (issue.code, issue.severity, issue.line_no, issue.field) == (
        "net-over-gross",
        "warning",
        1,
        "net_kg",
    )
    assert "net weight 120 kg is more than the gross weight 100 kg" in issue.message
    same = changed(line=1, net_kg=Decimal(100), gross_kg=Decimal(100))
    assert "net-over-gross" not in {code for code, *_ in codes(same)}


@pytest.mark.parametrize(
    ("term", "missing"),
    [
        ("FOB", []),
        ("EXW", []),
        ("CFR", ["freight_usd"]),
        ("CPT", ["freight_usd"]),
        ("CIF", ["freight_usd", "insurance_usd"]),
        ("CIP", ["freight_usd", "insurance_usd"]),
        (None, ["incoterm"]),
    ],
)
def test_a_term_that_includes_freight_needs_the_freight(term, missing):
    read = changed(incoterm=term, freight_usd=None, insurance_usd=None, cif_total_usd=None)
    assert codes(read) == [("missing-field", None, field) for field in missing]


def test_freight_is_asked_for_once():
    read = changed(incoterm="CIF", freight_usd=None)
    assert codes(read) == [("missing-field", None, "freight_usd")]


WEIGHTS = [
    ("Description", 0, 0),
    ("Cartons", 100, 0),
    ("Qty", 200, 0),
    ("Price", 300, 0),
    ("N.W.", 400, 0),
    ("G.W.", 500, 0),
    ("LAMP", 0, 40),
    ("25", 100, 40),
    ("500", 200, 40),
    ("2.00", 300, 40),
    ("90", 400, 40),
    ("100", 500, 40),
]


def test_a_value_from_the_wrong_column_is_flagged():
    def flagged(**values):
        right = {"quantity": 500, "cartons": 25, "net_kg": 90, "gross_kg": 100}
        numbers = {field: Decimal(value) for field, value in (right | values).items()}
        line = one_line(raw_text="LAMP", unit_price_usd=Decimal(2), **numbers)
        found = locate(Document((page_of(WEIGHTS),)), line)
        issues = [i for i in check(line, found) if i.code == "wrong-column"]
        assert all(i.severity == "warning" for i in issues)
        return [(i.line_no, i.field) for i in issues]

    assert flagged() == []
    assert flagged(quantity=25) == [(1, "quantity")]
    assert flagged(net_kg=100, gross_kg=90) == [(1, "net_kg"), (1, "gross_kg")]


def test_one_printed_number_given_for_two_values_is_flagged():
    page = page_of([("LAMP", 0, 0), ("500", 100, 0), ("2.00", 200, 0), ("1000.00", 300, 0)])
    line = one_line(
        raw_text="LAMP", quantity=Decimal(500), unit_price_usd=Decimal(2), cartons=Decimal(500)
    )
    issues = check(line, locate(Document((page,)), line))
    assert [(i.line_no, i.field) for i in issues if i.code == "wrong-column"] == [(1, "cartons")]


def test_a_value_only_some_lines_have_was_likely_misread():
    assert codes(changed(line=3, country_of_origin=None)) == [
        ("missing-field", 3, "country_of_origin")
    ]


def test_another_currency():
    assert codes(changed(currency="EUR")) == [("currency-not-usd", None, "currency")]


def test_no_lines():
    assert ("no-lines", None, None) in codes(RawInvoice(header=READ.header))


def test_repeated_lines():
    same_number = changed(line=2, line_no=1)
    assert codes(same_number) == [("duplicate-line", 1, None)]

    twice = READ.lines[0].model_copy(update={"line_no": 4})
    repeated = READ.model_copy(update={"lines": (*READ.lines, twice)})
    assert ("duplicate-line", 4, None) in codes(repeated)


def test_values_that_are_not_on_the_page():
    made_up = changed(line=3, unit_price_usd=Decimal("0.86"), line_value_usd=Decimal("4300.00"))
    made_up = made_up.model_copy(
        update={"header": made_up.header.model_copy(update={"number": "NST-2026-0471"})}
    )
    issues = check(made_up, locate(DOCUMENT, made_up))

    missing = [(i.line_no, i.field) for i in issues if i.code == "value-not-on-page"]
    assert missing == [(None, "number"), (3, "unit_price_usd"), (3, "line_value_usd")]


def words_under(document: Document, place) -> str:
    """The page's words whose middle is inside a place."""
    box = place.box
    inside = [
        word
        for word in document.pages[place.page.number - 1].words
        if box.x <= word.middle <= box.right and box.y <= word.centre <= box.bottom
    ]
    return " ".join(word.text for word in sorted(inside, key=lambda w: (round(w.y), w.x)))


def test_every_value_is_found_where_it_is_printed():
    places = locate(DOCUMENT, READ)

    assert {field: words_under(DOCUMENT, place) for field, place in places.header.items()} == {
        "number": "NST-2026-0417",
        "date": "12 Nov 2026",
        "incoterm": "FOB",
        "named_place": "Shenzhen, China",
        "currency": "USD",
        "fob_total_usd": "20,940.00",
        "freight_usd": "1,150.00",
        "insurance_usd": "62.82",
        "cif_total_usd": "22,152.82",
    }
    assert {field: words_under(DOCUMENT, place) for field, place in places.lines[1].items()} == {
        "raw_text": "TWS BT5.3 EARBUDS ENC W/ CHARGING CASE BLK/WHT",
        "quantity": "1,200",
        "unit": "PCS",
        "unit_price_usd": "6.20",
        "line_value_usd": "7,440.00",
        "country_of_origin": "CHINA",
    }
    assert [place.row for place in places.lines[1].values()] == [2] * 6


def one_line(**values) -> RawInvoice:
    return RawInvoice(header=RawHeader(), lines=(RawLine(line_no=1, **values),))


def test_the_same_number_twice_on_a_row_is_two_places():
    page = page_of(
        [("LAMP", 0, 0), ("10", 100, 0), ("5.00", 200, 0), ("50.00", 300, 0), ("10", 400, 0)]
    )
    line = one_line(
        raw_text="LAMP",
        quantity=Decimal(10),
        unit_price_usd=Decimal(5),
        line_value_usd=Decimal(50),
        cartons=Decimal(10),
    )
    (found,) = locate(Document((page,)), line).lines

    assert found["quantity"].box.x == 100
    assert found["cartons"].box.x == 400


def test_a_column_heading_decides_between_equal_numbers():
    head = [("Description", 0, 0), ("Cartons", 100, 0), ("Qty", 200, 0), ("Price", 300, 0)]
    page = page_of([*head, ("LAMP", 0, 40), ("10", 100, 40), ("10", 200, 40), ("5.00", 300, 40)])
    line = one_line(raw_text="LAMP", quantity=Decimal(10), unit_price_usd=Decimal(5))

    assert locate(Document((page,)), line).lines[0]["quantity"].box.x == 200


def test_a_unit_stuck_to_its_number_or_only_in_the_heading():
    head = [("Description", 0, 0), ("Qty (PCS)", 200, 0), ("Price", 300, 0)]
    line = one_line(raw_text="LAMP", quantity=Decimal(10), unit="PCS", unit_price_usd=Decimal(5))

    def unit_place(*words):
        page = page_of([*head, ("LAMP", 0, 40), ("5.00", 300, 40), *words])
        return locate(Document((page,)), line).lines[0].get("unit")

    assert unit_place(("10PCS", 200, 40)).box.y == 40
    assert unit_place(("10", 200, 40)) is None  # "Qty (PCS)" is one word on this page
    head[1:2] = [("Qty", 200, 0), ("(PCS)", 222, 0)]
    assert unit_place(("10", 200, 40)).box.y == 0


def test_origin_needs_a_statement_and_not_an_address():
    words = [
        ("LAMP", 0, 0),
        ("10", 100, 0),
        ("5.00", 200, 0),
        ("Shenzhen,", 0, 300),
        ("China", 60, 300),
    ]
    line = one_line(
        raw_text="LAMP", quantity=Decimal(10), unit_price_usd=Decimal(5), country_of_origin="CN"
    )
    assert "country_of_origin" not in locate(Document((page_of(words),)), line).lines[0]

    other = page_of([("Origin:", 0, 0), ("PRC", 60, 0)], number=2)
    place = locate(Document((page_of(words), other)), line).lines[0]["country_of_origin"]
    assert place.page.number == 2
    other = page_of([("Origin:", 0, 0), ("India", 60, 0)], number=2)
    assert "country_of_origin" not in locate(Document((page_of(words), other)), line).lines[0]


def test_a_description_may_have_small_reading_slips_on_a_scan_only():
    words = [("SMART", 0, 0), ("WATCH", 40, 0), ("AM0LED", 80, 0), ("IP67", 130, 0), ("5", 200, 0)]
    line = one_line(raw_text="SMART WATCH AMOLED IP67", quantity=Decimal(5))

    scan = Document((page_of(words, source="ocr"),))
    assert locate(scan, line).lines[0]["raw_text"].box.right == 154
    assert "raw_text" not in locate(Document((page_of(words),)), line).lines[0]


def test_a_line_without_a_description_is_found_by_its_numbers():
    page = page_of([("LAMP", 0, 0), ("5", 100, 0), ("2.00", 200, 0)])
    line = one_line(quantity=Decimal(5), unit_price_usd=Decimal(2))
    assert set(locate(Document((page,)), line).lines[0]) == {"quantity", "unit_price_usd"}


def test_stray_letters_do_not_spell_a_description():
    page = page_of([("LAMP", 0, 0), ("DESK", 40, 0), ("5", 100, 0), ("2.00", 200, 0)])
    line = one_line(raw_text="LED SKY", quantity=Decimal(5), unit_price_usd=Decimal(2))
    assert "raw_text" not in locate(Document((page,)), line).lines[0]


def test_a_line_that_is_nowhere_on_the_page_has_no_places():
    page = page_of([("LAMP", 0, 0), ("10", 100, 0)])
    line = one_line(raw_text="ROCKET", quantity=Decimal(3), unit_price_usd=Decimal(7))
    assert locate(Document((page,)), line).lines == [{}]


def test_a_description_of_signs_only_is_not_found():
    page = page_of([("10", 100, 0), ("5.00", 200, 0), ("50", 300, 0)])
    line = one_line(raw_text="--", quantity=Decimal(10), unit_price_usd=Decimal(5))
    assert set(locate(Document((page,)), line).lines[0]) == {"quantity", "unit_price_usd"}
