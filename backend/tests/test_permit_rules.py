from pathlib import Path

import pytest

from app.permits.rules import RULES_DIR, RuleError, load_rules
from app.tariff.store import get_tariff

KNOWN = ["8517.62.30", "8517.62.70", "8518.30.00", "8539.52.00"]

GOOD = """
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
words = ["wifi", "dual band"]
words_mean = "Wi-Fi equipment"

[[rules.when]]
hs = ["8517.62.70"]
confidence = "check"
"""


def write(folder: Path, text: str, name: str = "btrc.toml") -> Path:
    (folder / name).write_text(text, encoding="utf-8")
    return folder


def test_reads_a_rule_with_its_conditions(tmp_path):
    book = load_rules(write(tmp_path, GOOD), KNOWN)

    rule = book.rules[0]
    assert rule.id == "btrc-noc"
    assert rule.agency == "BTRC"
    assert rule.clp_code == "3803"
    assert rule.scope == "line"
    assert rule.clauses[0].prefixes == ("85176230",)
    assert rule.clauses[0].words == (("wifi",), ("dual", "band"))
    assert rule.clauses[1].confidence == "check"


def test_the_real_rule_files_load_and_every_code_is_in_the_tariff():
    book = load_rules(RULES_DIR, get_tariff().codes)

    assert len(book.rules) >= 20
    assert {"BTRC", "BSTI", "DGDA", "DoE", "DoEX", "BAEC", "PQW"} <= set(book.agencies)


def test_every_real_rule_cites_an_official_https_source():
    book = load_rules(RULES_DIR, get_tariff().codes)

    for rule in book.rules:
        assert rule.sources, rule.id
        assert all(url.startswith("https://") for url in rule.sources), rule.id


@pytest.mark.parametrize(
    ("change", "message"),
    [
        (('sources = ["https://example.gov.bd/guideline.pdf"]', "sources = []"), "no source"),
        (("https://example.gov.bd", "http://example.gov.bd"), "https"),
        (('confidence = "required"', 'confidence = "maybe"'), "confidence"),
        (('hs = ["8517.62.30"]', 'hs = ["8517.6"]'), "8517.6"),
        (('hs = ["8517.62.30"]', 'hs = ["9999.99"]'), "matches no tariff line"),
        (('hs = ["8517.62.30"]', "hs = []"), "no HS code"),
        (('words_mean = "Wi-Fi equipment"', ""), "words_mean"),
        (('checked = "2026-12-04"', 'checked = "last week"'), "checked"),
        (('id = "btrc-noc"', 'id = "BTRC NOC"'), "id"),
        (('reason = "Radio equipment needs prior permission."', 'reason = " "'), "reason"),
        (('clp_code = "3803"', "clp_code = 3803"), "clp_code"),
        (('confidence = "check"', 'confidence = "sometimes"'), "confidence"),
        (('hs = ["8517.62.70"]', 'hs = ["8517.62.70"]\nheading = "x"'), "heading"),
        (('words = ["wifi", "dual band"]', 'words = "wifi"'), "list of words"),
        (('words = ["wifi", "dual band"]', 'words = ["-"]'), "list of words"),
        (('confidence = "check"', 'confidence = "required"'), "only lower"),
        (('confidence = "check"', 'confidence = "check"\nonly_with_words = 1'), "true or false"),
        (('confidence = "check"', 'confidence = "check"\nonly_with_words = true'), "needs words"),
        (('checked = "2026-12-04"', 'checked = "2026-12-04"\nscope = "both"'), "scope"),
        (('clp_code = "3803"', 'clp_code = "3803"\nagencey = "x"'), "unknown key agencey"),
    ],
)
def test_a_broken_rule_stops_the_load_and_says_where(tmp_path, change, message):
    old, new = change
    assert old in GOOD

    with pytest.raises(RuleError, match=message) as error:
        load_rules(write(tmp_path, GOOD.replace(old, new)), KNOWN)
    assert "btrc.toml" in str(error.value)


def test_two_rules_with_the_same_id_stop_the_load(tmp_path):
    write(tmp_path, GOOD)
    write(tmp_path, GOOD.replace('"BTRC"', '"Other"'), name="other.toml")

    with pytest.raises(RuleError, match="btrc-noc is used twice"):
        load_rules(tmp_path, KNOWN)


def test_a_line_rule_needs_a_condition_and_a_consignment_rule_must_not_have_one(tmp_path):
    no_condition = GOOD.split("[[rules.when]]")[0]
    with pytest.raises(RuleError, match="no condition"):
        load_rules(write(tmp_path, no_condition), KNOWN)

    consignment = 'confidence = "required"\nscope = "consignment"'
    with_scope = GOOD.replace('confidence = "required"', consignment)
    with pytest.raises(RuleError, match="consignment"):
        load_rules(write(tmp_path, with_scope), KNOWN)


def test_unreadable_toml_and_an_empty_folder_stop_the_load(tmp_path):
    with pytest.raises(RuleError, match="no rule files"):
        load_rules(tmp_path, KNOWN)

    with pytest.raises(RuleError, match=r"btrc\.toml"):
        load_rules(write(tmp_path, "agency = "), KNOWN)


@pytest.mark.parametrize(
    ("text", "message"),
    [
        ('agency = "A"\nagency_full = "B"\nrules = ["x"]', "must be a table"),
        ('agency = "A"\nagency_full = "B"\nrules = []', "no \\[\\[rules\\]\\]"),
        ('agency = "A"\nagency_full = "B"', "no \\[\\[rules\\]\\]"),
    ],
)
def test_a_file_without_proper_rule_tables_stops_the_load(tmp_path, text, message):
    with pytest.raises(RuleError, match=message):
        load_rules(write(tmp_path, text), KNOWN)


def test_a_condition_that_is_not_a_table_stops_the_load(tmp_path):
    text = GOOD.split("[[rules.when]]")[0] + 'when = ["8517.62.30"]\n'

    with pytest.raises(RuleError, match=r"\[\[rules.when\]\] must be a table"):
        load_rules(write(tmp_path, text), KNOWN)
