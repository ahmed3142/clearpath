from pathlib import Path

import pytest

from app.permits.engine import InvoiceLine, check_permits
from app.permits.rules import RULES_DIR, load_rules
from app.tariff.store import get_tariff

RULES = """
agency = "BTRC"
agency_full = "Bangladesh Telecommunication Regulatory Commission"

[[rules]]
id = "btrc-noc"
document = "Import NOC"
clp_code = "3803"
confidence = "required"
reason = "Radio equipment needs prior permission."
where_to_apply = "BSW"
sources = ["https://example.gov.bd/guideline.pdf"]
checked = "2026-12-04"

[[rules.when]]
hs = ["8517.62.30"]
words = ["wifi", "wi fi", "wireless", "dual band"]
words_mean = "wireless (Wi-Fi)"

[[rules.when]]
hs = ["8517.62.70"]
confidence = "check"

[[rules]]
id = "bank-lc"
scope = "consignment"
document = "L/C"
confidence = "required"
reason = "Filed with every Bill of Entry."
where_to_apply = "Bank"
sources = ["https://example.gov.bd/order.pdf"]
checked = "2026-12-04"
"""

CODES = ["8517.62.30", "8517.62.70", "8507.80.10"]


@pytest.fixture
def book(tmp_path: Path):
    (tmp_path / "btrc.toml").write_text(RULES, encoding="utf-8")
    return load_rules(tmp_path, CODES)


def by_id(report):
    return {check.id: check for check in report.checks}


def test_a_matching_code_and_word_is_a_required_permit(book):
    report = check_permits([InvoiceLine(1, "8517.62.30", "WIFI6 AX3000 ROUTER")], book)

    noc = by_id(report)["btrc-noc"]
    assert noc.lines == (1,)
    assert noc.confidence == "required"
    assert noc.status == "missing"
    assert noc.conditions == ()
    assert noc.agency == "BTRC"
    assert noc.clp_code == "3803"


@pytest.mark.parametrize(
    "text",
    ["WIFI6 ROUTER", "Wi-Fi router", "WIRELESS ROUTER", "DUAL-BAND ROUTER", "dual band router"],
)
def test_words_match_whole_words_with_a_trailing_version_number(book, text):
    report = check_permits([InvoiceLine(1, "8517.62.30", text)], book)

    assert by_id(report)["btrc-noc"].confidence == "required"


@pytest.mark.parametrize("text", ["WIFIX ROUTER", "WIRELESSLY", "GIGABIT SWITCH 8 PORT"])
def test_a_code_match_without_the_words_asks_the_agent_to_confirm(book, text):
    report = check_permits([InvoiceLine(3, "8517.62.30", text)], book)

    checks = by_id(report)
    assert "btrc-noc" not in checks
    confirm = checks["btrc-noc-confirm"]
    assert confirm.confidence == "check"
    assert confirm.lines == (3,)
    assert confirm.conditions == (
        "Line 3: applies only if the goods are wireless (Wi-Fi). The invoice line does not say.",
    )


def test_a_clause_can_lower_the_confidence_to_check(book):
    report = check_permits(
        [InvoiceLine(1, "8517.62.30", "WIFI ROUTER"), InvoiceLine(6, "8517.62.70", "SMART WATCH")],
        book,
    )

    checks = by_id(report)
    assert checks["btrc-noc"].lines == (1,)
    assert checks["btrc-noc-confirm"].lines == (6,)
    assert checks["btrc-noc-confirm"].conditions == ()


def test_a_held_permit_is_on_file_under_both_ids(book):
    lines = [InvoiceLine(1, "8517.62.30", "WIFI ROUTER"), InvoiceLine(2, "8517.62.70", "WATCH")]

    report = check_permits(lines, book, on_file={"btrc-noc", "bank-lc"})

    assert {check.id: check.status for check in report.checks} == {
        "btrc-noc": "on file",
        "btrc-noc-confirm": "on file",
        "bank-lc": "on file",
    }


def test_a_consignment_rule_covers_every_line(book):
    lines = [InvoiceLine(n, "8507.80.10", "POWER BANK") for n in (1, 2)]

    assert by_id(check_permits(lines, book))["bank-lc"].lines == (1, 2)


def test_lines_no_rule_covers_say_none_found_never_not_needed(book):
    lines = [InvoiceLine(4, "8507.80.10", "POWER BANK"), InvoiceLine(1, "8517.62.30", "WIFI")]

    report = check_permits(lines, book)

    none = by_id(report)["none-found"]
    assert none.lines == (4,)
    assert none.status == "not required"
    assert none.confidence == "check"
    assert "None of our 1 permit rule for goods" in none.reason
    assert "BTRC" in none.reason
    assert "not needed" not in none.document + none.reason
    assert report.rules_checked == 2


def test_no_none_found_entry_when_every_line_is_covered(book):
    report = check_permits([InvoiceLine(1, "8517.62.30", "WIFI ROUTER")], book)

    assert "none-found" not in by_id(report)


def test_the_round_1_sample_consignment_gets_the_mockup_flags():
    book = load_rules(RULES_DIR, get_tariff().codes)
    lines = [
        InvoiceLine(1, "8517.62.30", "WIFI6 AX3000 DUAL BAND ROUTER W/ 4 ANT, 2.4G+5.8G, IPV6"),
        InvoiceLine(2, "8518.30.00", "TWS BT5.3 EARBUDS ENC W/CHARGING CASE ASSTD COLOR"),
        InvoiceLine(3, "8539.52.00", "LED BULB LIGHT 12W E27 A60 6500K AC220-240V"),
        InvoiceLine(4, "8507.80.10", "POWER BANK 10000MAH 22.5W PD+QC LI-POLYMER"),
        InvoiceLine(5, "8504.40.90", "PD 20W USB-C FAST CHARGER WALL ADAPTOR"),
        InvoiceLine(6, "8517.62.70", 'SMART WATCH 1.85" AMOLED BT CALLING'),
    ]

    checks = by_id(check_permits(lines, book))

    assert checks["btrc-noc-radio"].lines == (1,)
    assert checks["btrc-noc-radio"].confidence == "required"
    assert checks["btrc-noc-bluetooth"].lines == (2, 6)
    assert checks["btrc-noc-bluetooth"].confidence == "check"
    assert checks["btrc-enlistment"].lines == (1,)
    assert checks["btrc-enlistment-confirm"].lines == (2, 6)
    assert checks["bsti-led-lamp"].lines == (3,)
    assert checks["bsti-led-lamp"].confidence == "required"
    assert checks["none-found"].lines == (4, 5)
    assert checks["ccie-irc"].lines == (1, 2, 3, 4, 5, 6)
    assert checks["bank-lc-lca"].lines == (1, 2, 3, 4, 5, 6)


OVERLAP = """
agency = "DGDA"
agency_full = "Directorate General of Drug Administration"

[[rules]]
id = "dgda-material"
document = "Block-list approval"
confidence = "check"
reason = "Medicine ingredients."
where_to_apply = "BSW"
sources = ["https://example.gov.bd/clp.pdf"]
checked = 2026-12-04

[[rules.when]]
hs = ["29"]
words = ["usp"]
words_mean = "a pharmaceutical grade"

[[rules.when]]
hs = ["2941"]
"""


def swap_conditions(text: str) -> str:
    head, first, second = text.split("[[rules.when]]")
    return f"{head}[[rules.when]]{second.rstrip()}\n\n[[rules.when]]{first.rstrip()}\n"


@pytest.mark.parametrize("rules", [OVERLAP, swap_conditions(OVERLAP)])
def test_when_two_conditions_cover_a_line_the_plain_match_wins(tmp_path, rules):
    (tmp_path / "dgda.toml").write_text(rules, encoding="utf-8")
    book = load_rules(tmp_path, ["2941.10.00", "2915.21.00"])

    report = check_permits(
        [
            InvoiceLine(1, "2941.10.00", "AMOXICILLIN TRIHYDRATE"),
            InvoiceLine(2, "2915.21.00", "ACETIC ACID"),
        ],
        book,
    )

    material = by_id(report)["dgda-material"]
    assert material.lines == (1, 2)
    assert material.conditions == (
        "Line 2: applies only if the goods are a pharmaceutical grade. "
        "The invoice line does not say.",
    )


@pytest.mark.parametrize(
    "text",
    ["Wired router, no WiFi", "ETHERNET ROUTER (NON-WIRELESS)", "ROUTER W/O WIFI", "not wireless"],
)
def test_a_negated_word_is_not_a_match(book, text):
    report = check_permits([InvoiceLine(1, "8517.62.30", text)], book)

    checks = by_id(report)
    assert "btrc-noc" not in checks
    assert checks["btrc-noc-confirm"].confidence == "check"


def test_a_12_volt_led_lamp_is_only_check_because_the_bsti_list_covers_mains_lamps():
    book = load_rules(RULES_DIR, get_tariff().codes)

    checks = by_id(check_permits([InvoiceLine(1, "8539.52.00", "LED BULB 12V MR16 5W")], book))

    assert "bsti-led-lamp" not in checks
    assert (
        checks["bsti-led-lamp-confirm"]
        .conditions[0]
        .startswith("Line 1: applies only if the goods are mains-voltage LED lamps")
    )


def test_none_found_still_reads_well_with_no_line_rules(tmp_path):
    (tmp_path / "bank.toml").write_text(
        RULES.split('[[rules]]\nid = "btrc-noc"')[0] + "[[rules]]" + RULES.split("[[rules]]")[-1],
        encoding="utf-8",
    )
    book = load_rules(tmp_path, CODES)

    none = by_id(check_permits([InvoiceLine(1, "8507.80.10", "POWER BANK")], book))["none-found"]

    assert none.reason.startswith("None of our 0 permit rules for goods covers this code.")
    assert "Our rules cover no goods yet." in none.reason


@pytest.mark.parametrize("code", ["8517.62.60", "8504.40.90", "9405.11.00"])
def test_wifi_goods_under_another_code_still_raise_the_btrc_noc(code):
    book = load_rules(RULES_DIR, get_tariff().codes)

    checks = by_id(check_permits([InvoiceLine(1, code, "WIFI6 AX3000 ROUTER")], book))

    assert "btrc-noc-radio" not in checks
    confirm = checks["btrc-noc-radio-confirm"]
    assert confirm.confidence == "check"
    assert "the invoice says the goods are wireless (Wi-Fi)" in confirm.conditions[0]
    assert checks["btrc-enlistment-confirm"].lines == (1,)


@pytest.mark.parametrize("code", ["9102.19.90", "9101.19.90", "8517.62.60"])
@pytest.mark.parametrize(
    "text",
    [
        'SMART WATCH 1.85" AMOLED BT CALLING HR/SPO2 IP67 MODEL QW-W18',
        "SMARTWATCH",
        "BT5.3 EARBUDS",
    ],
)
def test_bluetooth_goods_under_another_code_still_raise_the_btrc_checks(code, text):
    book = load_rules(RULES_DIR, get_tariff().codes)

    checks = by_id(check_permits([InvoiceLine(6, code, text)], book))

    assert checks["btrc-noc-bluetooth"].lines == (6,)
    assert checks["btrc-enlistment-confirm"].lines == (6,)


@pytest.mark.parametrize("text", ["USB CHARGER 65W", "NO WIFI CAMERA", ""])
def test_a_broad_code_without_the_words_raises_nothing(text):
    book = load_rules(RULES_DIR, get_tariff().codes)

    checks = by_id(check_permits([InvoiceLine(1, "8504.40.90", text)], book))

    assert not [check_id for check_id in checks if check_id.startswith("btrc")]
