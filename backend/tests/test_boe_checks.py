from app.boe.checks import permit_report, run_checks
from app.boe.taxes import line_taxes
from app.permits.rules import get_rules
from app.tariff.store import get_tariff
from tests.boe_sample import consignment, sample_body, with_line, with_part


def checks_in_order(body: dict | None = None) -> list:
    parsed = consignment(body)
    tariff = get_tariff()
    report = permit_report(parsed, tariff, get_rules())
    return run_checks(parsed, line_taxes(parsed, tariff), tariff, report)


def checks_for(body: dict | None = None) -> dict:
    return {check.id: check for check in checks_in_order(body)}


def test_the_sample_gives_the_mockups_results():
    checks = checks_for()

    assert {key: check.result for key, check in checks.items()} == {
        "permits": "fail",
        "vat-wording-1": "warn",
        "exchange-rate-date": "warn",
        "invoice-sum": "pass",
        "mass-packages": "pass",
        "hs-in-tariff": "pass",
        "hs-confirmed": "pass",
        "lc-covers-invoice": "pass",
        "freight-cap": "pass",
    }


def test_blocking_checks_come_first_and_order_is_otherwise_kept():
    found = checks_in_order()

    assert [check.result for check in found][:3] == ["fail", "warn", "warn"]
    assert [check.id for check in found if check.result == "pass"][:2] == [
        "invoice-sum",
        "mass-packages",
    ]
    assert found[0].blocking and not found[1].blocking


def test_the_sample_details_match_the_mockup_figures():
    checks = checks_for()

    assert checks["invoice-sum"].detail == (
        "Lines add up to FOB USD 68,960.00. Plus freight 1,640.00 and insurance 84.00 gives "
        "CIF USD 70,684.00, the invoice total."
    )
    assert "Gross 2,199.0 kg against net 1,475.0 kg" in checks["mass-packages"].detail
    assert "260 cartons on the packing list and on the B/L" in checks["mass-packages"].detail
    assert "rises by ৳3,64,390 (TTI 36.75% instead of 20.25%)" in checks["vat-wording-1"].detail
    assert checks["lc-covers-invoice"].detail.endswith("USD 316.00 left on the LC.")
    assert checks["freight-cap"].detail.startswith("Freight USD 1,640.00 is 2.38% of FOB.")
    assert checks["exchange-rate-date"].detail.startswith(
        "124.7500 is Bangladesh Bank's weighted average on 2 Dec 2026, "
        "not confirmed as the customs rate."
    )


def test_missing_permits_fail_and_name_the_agency_and_lines():
    check = checks_for()["permits"]

    assert "BTRC" in check.detail and "line 1" in check.detail
    assert "BSTI" in check.detail and "line 3" in check.detail
    assert check.source and check.source.startswith("https://")
    assert "Also confirm: BTRC" in check.detail
    assert check.detail.endswith(
        "Checked against our 24 permit rules; none of those for goods covers lines 4 and 5."
    )
    assert "None found" not in check.detail and check.lines == (1, 2, 3, 6)


def test_permits_on_file_leave_only_what_to_confirm():
    held = ["ccie-irc", "bank-lc-lca", "btrc-noc-radio", "btrc-enlistment", "bsti-led-lamp"]

    check = checks_for(sample_body(onFile=held))["permits"]

    assert check.result == "warn"
    assert check.detail.startswith("Confirm before filing:")


def test_every_permit_on_file_passes():
    body = sample_body(lines=[with_line(3)["lines"][2]], onFile=["ccie-irc", "bank-lc-lca"])
    body["onFile"].append("bsti-led-lamp")
    body["transport"] = {**body["transport"], "packages": 100, "grossKg": 780}
    body["invoice"] = {**body["invoice"], "fobTotalUsd": None, "cifTotalUsd": None}

    check = checks_for(body)["permits"]

    assert check.result == "pass"


def test_a_printed_total_that_differs_from_the_lines_fails():
    check = checks_for(with_part("invoice", cifTotalUsd=70684.01))["invoice-sum"]

    assert check.result == "fail"
    assert "but the invoice prints CIF USD 70,684.01" in check.detail


def test_without_a_printed_total_the_sum_cannot_be_checked():
    check = checks_for(with_part("invoice", cifTotalUsd=None, fobTotalUsd=None))["invoice-sum"]

    assert check.result == "warn"


def test_only_the_printed_totals_are_claimed_to_match():
    check = checks_for(with_part("invoice", cifTotalUsd=None))["invoice-sum"]

    assert check.result == "pass"
    assert check.detail.endswith("The printed FOB total matches; no CIF total was entered.")


def test_weights_and_package_counts_must_add_up():
    body = with_line(2, grossKg=90)
    body["transport"] = {**body["transport"], "packages": 261}

    check = checks_for(body)["mass-packages"]

    assert check.result == "fail"
    assert check.detail.startswith("Gross mass is below net mass on line 2")
    assert "the B/L gives gross 2,199.0 kg but the lines add up to 2,099.0 kg" in check.detail
    assert "the packing list counts 260 cartons but the B/L 261" in check.detail
    assert check.lines == (2,)


def test_a_code_outside_the_tariff_fails():
    check = checks_for(with_line(4, hsCode="9999.99.99"))["hs-in-tariff"]

    assert check.result == "fail"
    assert "Line 4: 9999.99.99 is not in the FY2026-27 Operative Tariff." in check.detail


def test_lines_without_codes_need_confirmation():
    body = sample_body()
    body["lines"] = [{**line, "hsCode": None, "hsConfirmed": False} for line in body["lines"]]

    checks = checks_for(body)

    assert checks["hs-in-tariff"].result == "confirm"
    assert checks["hs-in-tariff"].title == "No HS codes to check yet"
    assert "not checked: lines 1, 2, 3, 4, 5 and 6" in checks["permits"].detail
    assert checks["hs-confirmed"].detail.startswith("Lines 1, 2, 3, 4, 5 and 6 have no code yet.")


def test_without_any_code_the_importers_own_documents_are_still_asked_for():
    """A new invoice: no code suggested yet, and nothing marked as on file."""
    body = sample_body()
    body["lines"] = [{**line, "hsCode": None, "hsConfirmed": False} for line in body["lines"]]

    permits = checks_for({**body, "onFile": []})["permits"]

    assert permits.result == "fail" and permits.lines == ()
    assert "Not on file: CCI&E Import Registration Certificate (IRC). Apply" in permits.detail


def test_unconfirmed_and_missing_codes_are_named():
    body = with_line(3, hsConfirmed=False)
    body["lines"][4] = {**body["lines"][4], "hsCode": None, "hsConfirmed": False}

    check = checks_for(body)["hs-confirmed"]

    assert check.result == "confirm" and check.blocking
    assert check.detail == (
        "The codes on line 3 are suggestions the agent has not confirmed, so their taxes are "
        "provisional. Line 5 has no code yet. Confirm each code on the Classify step."
    )
    assert check.lines == (3, 5)


def test_a_duty_that_is_not_a_percentage_is_left_to_the_agent():
    manual = next(line for line in get_tariff().lines if line.manual_reason)

    check = checks_for(with_line(5, hsCode=manual.code))["duty-by-hand"]

    assert check.result == "confirm" and check.blocking
    assert check.detail.startswith(f"Line 5: HS {manual.code}:")
    assert check.detail.endswith("by hand. Until then the total tax leaves these lines out.")


def test_no_vat_wording_check_without_a_router_line():
    assert "vat-wording-1" not in checks_for(with_line(1, hsCode="8517.62.90"))


def test_an_lc_short_of_the_invoice_fails_and_no_lc_drops_the_check():
    short = checks_for(with_part("lc", amountUsd=70000))["lc-covers-invoice"]

    assert short.result == "fail"
    assert "USD 684.00 short of the invoice's CIF USD 70,684.00" in short.detail
    assert "lc-covers-invoice" not in checks_for(sample_body(lc=None))


def test_an_fob_invoice_is_compared_with_the_lc_at_fob():
    check = checks_for(with_part("invoice", incoterm="FOB"))["lc-covers-invoice"]

    assert "against invoice FOB USD 68,960.00" in check.detail


def test_d_terms_include_freight_and_insurance():
    check = checks_for(with_part("invoice", incoterm="DDP"))["lc-covers-invoice"]

    assert "against invoice DDP USD 70,684.00" in check.detail


def test_a_customs_rate_passes_as_entered():
    check = checks_for(with_part("exchangeRate", isCustomsRate=True))["exchange-rate-date"]

    assert check.result == "pass"
    assert check.detail.startswith("124.7500 was entered as the customs rate of 2 Dec 2026")


def test_a_customs_rate_older_than_the_invoice_is_flagged():
    body = with_part("exchangeRate", isCustomsRate=True, asOf="2026-11-01")

    check = checks_for(body)["exchange-rate-date"]

    assert check.result == "warn"
    assert "before the invoice date 12 Nov 2026" in check.detail


def test_freight_above_a_fifth_of_fob_is_flagged():
    check = checks_for(with_part("invoice", freightUsd=14000, cifTotalUsd=None))["freight-cap"]

    assert check.result == "warn"
    assert "20.30% of FOB" in check.detail
