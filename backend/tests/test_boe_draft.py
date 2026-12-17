from decimal import Decimal

from app.boe.draft import build_draft
from app.boe.taxes import line_taxes, total_tax
from app.tariff.store import get_tariff
from tests.boe_sample import consignment, sample_body, with_line, with_part

# The Round 1 mockup's figures (src/lib/sample-data.ts), worked out by hand from the tariff.
MOCKUP_ITEM_TAXES = [447205, 1128489, 514460, 608334, 454326, 942623]
MOCKUP_GENERAL_BOXES = [
    *("1", "2", "3", "4", "5", "6", "7", "8", "9", "11", "13", "14"),
    *(str(n) for n in range(15, 31)),
    *("40", "44", "48", "49"),
]


def draft_for(body: dict | None = None):
    parsed = consignment(body)
    taxes = line_taxes(parsed, get_tariff())
    return build_draft(parsed, taxes), taxes


def boxes(found) -> dict:
    return {b.box: b for b in found}


def test_reproduces_the_mockups_taxes_and_total():
    draft, taxes = draft_for()

    assert [item.tax_total for item in draft.items] == MOCKUP_ITEM_TAXES
    assert total_tax(taxes) == 4_095_437
    assert draft.accounting[-1].value == "4,095,437.00"
    assert draft.accounting[-1].verified


def test_keeps_the_mockups_box_layout():
    draft, _ = draft_for()

    assert [b.box for b in draft.header] == ["Office Code", "Registration", "Manifest"]
    assert [b.box for b in draft.general] == MOCKUP_GENERAL_BOXES
    assert [b.box for b in draft.items[0].boxes] == [
        *("31", "32", "33", "34", "35", "37", "38", "41", "42", "46"),
    ]
    assert [b.label for b in draft.accounting][-1] == "Total declaration BDT"
    assert len(draft.notes) == 4


def test_fills_the_first_item_as_the_mockup_does():
    draft, _ = draft_for()
    item = draft.items[0]
    found = boxes(item.boxes)

    assert found["33"].value == "8517.62.30"
    assert found["33"].note.startswith("8-digit code 85176230 in the Operative Tariff.")
    assert found["41"].value == "600 PCS"
    assert found["42"].value == "17,527.50"
    assert found["42"].note.startswith(
        "Item price in USD: FOB 17,100.00 plus allocated freight and insurance 427.50."
    )
    assert found["46"].value == "2,208,422.00"
    assert found["46"].note == (
        "BDT. (CIF 17,527.50 + 1% landing 175.28) x 124.7500, rounded to whole taka."
    )
    assert [(row.type, row.tax_base, row.amount) for row in item.taxes] == [
        ("CD", 2208422, 220842),
        ("RD", 2208422, 0),
        ("SD", 2429264, 0),
        ("VAT", 2429264, 0),
        ("AT", 2429264, 182195),
        ("AIT", 2208422, 44168),
    ]
    assert item.taxes[4].rate_pct == Decimal("7.5")


def test_fills_the_general_boxes_as_the_mockup_does():
    draft, _ = draft_for()
    found = boxes(draft.general)

    assert found["8"].parts[0].value == "0012345670101"
    assert found["18"].value == "MV BAY LANTERN (sample) 2611W / SG"
    assert found["20"].value == "CIF CHITTAGONG"
    assert found["22"].value == "USD 70,684.00"
    assert found["23"].value == "124.7500" and not found["23"].verified
    assert found["23"].note.startswith("Bangladesh Bank's weighted average, 2 Dec 2026.")
    assert (found["24"].value, found["25"].value, found["26"].value) == ("01", "1", "3")
    assert found["28"].value == "LC 108826010457"
    assert found["29"].note.endswith("301 = Customs House, Chattogram.")
    assert found["40"].parts[0].value == "47"
    assert found["44"].value == "INV QHB-2611-0387 / 12-11-2026"


def test_an_unconfirmed_code_is_taxed_but_left_off_the_form():
    draft, _ = draft_for(with_line(2, hsConfirmed=False))
    item = draft.items[1]

    assert item.provisional and item.hs_code == "8518.30.00"
    assert boxes(item.boxes)["33"].value == ""
    assert item.tax_total == MOCKUP_ITEM_TAXES[1]
    assert "Provisional" in draft.accounting[-1].note
    assert not draft.accounting[-1].verified


def test_a_line_without_a_tax_says_why():
    body = with_line(3, hsCode="9999.99.99")
    body["lines"][4] = {**body["lines"][4], "hsCode": None, "hsConfirmed": False}

    draft, taxes = draft_for(body)

    assert draft.items[2].taxes == [] and draft.items[2].tax_total is None
    assert draft.items[2].no_tax_reason == "HS 9999.99.99 is not in the 2026-27 tariff"
    assert boxes(draft.items[2].boxes)["33"].note == "Not in the Operative Tariff."
    assert boxes(draft.items[2].boxes)["46"].value == ""
    assert boxes(draft.items[2].boxes)["46"].note == (
        "No assessable value. HS 9999.99.99 is not in the 2026-27 tariff."
    )
    assert draft.items[4].no_tax_reason == "No HS code yet"
    assert total_tax(taxes) == sum(MOCKUP_ITEM_TAXES) - MOCKUP_ITEM_TAXES[2] - MOCKUP_ITEM_TAXES[4]


def test_a_customs_rate_and_no_lc_or_inland_leg():
    body = with_part("exchangeRate", isCustomsRate=True, source="NBR customs rate")
    body = {**body, "lc": None, "officeCode": "101"}
    body["transport"] = {**body["transport"], "inlandMode": None, "containers": []}

    found = boxes(draft_for(body)[0].general)

    assert found["23"].verified
    assert found["23"].note == "Entered as the customs rate of 2 Dec 2026."
    assert found["24"].value == "" and found["28"].value == ""
    assert found["26"].note == "Not given."
    assert found["19"].value == "0"
    assert found["29"].note == "Office of entry per a secondary source (unverified)."


def test_a_customs_rate_older_than_the_invoice_is_not_verified():
    body = with_part("exchangeRate", isCustomsRate=True, asOf="2026-11-01")

    assert not boxes(draft_for(body)[0].general)["23"].verified


def test_quantities_and_terms_are_printed_as_given():
    body = with_line(1, quantity="12.5")
    body["invoice"] = {**body["invoice"], "namedPlace": ""}

    draft, _ = draft_for(body)

    assert boxes(draft.items[0].boxes)["41"].value == "12.5 PCS"
    assert boxes(draft.items[1].boxes)["41"].value == "2,000 PCS"
    assert boxes(draft.general)["20"].value == "CIF"


def test_other_declaration_types_and_mixed_origins_are_marked():
    body = with_line(2, origin="VN")
    body["declarationType"] = "IM 7"

    found = boxes(draft_for(body)[0].general)

    assert not found["1"].verified
    assert found["16"].value == "Various"


def test_a_missing_address_and_cpc_leave_the_boxes_plain():
    body = sample_body(cpc=None)
    body["importer"] = {**body["importer"], "address": ""}

    draft, _ = draft_for(body)

    assert boxes(draft.general)["8"].value == "Dhanshiri Digital Ltd. (sample)"
    assert [p.value for p in boxes(draft.items[0].boxes)["37"].parts] == ["", ""]
