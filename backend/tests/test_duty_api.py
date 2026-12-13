"""The API must return what the screens already know how to draw."""

import json
from copy import deepcopy
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

from app.main import create_app

FIXTURE = json.loads((Path(__file__).parent / "fixtures" / "mockup_duty.json").read_text())
URL = "/v1/duty/calculate"


def mockup_fields(lines: list[dict]) -> list[dict]:
    """The fields the Round 1 screens know, without the ones added since."""
    return [{k: line[k] for k in FIXTURE["publishedTable"][0]} for line in lines]


@pytest.fixture
def client() -> TestClient:
    return TestClient(create_app())


@pytest.fixture
def consignment() -> dict:
    confirmed = [c for c in FIXTURE["cases"] if c["confirmed"]]
    return {
        "exchangeRate": FIXTURE["exchangeRate"],
        "freightUsd": FIXTURE["freightUsd"],
        "insuranceUsd": FIXTURE["insuranceUsd"],
        "lines": [
            {
                "lineNo": c["expected"]["lineNo"],
                "hsCode": c["expected"]["hsCode"],
                "fobUsd": c["fobUsd"],
                "rates": c["expected"]["rates"],
            }
            for c in confirmed
        ],
    }


def test_sample_consignment_returns_the_published_table(client, consignment):
    body = client.post(URL, json=consignment).json()

    assert body["success"] is True
    assert mockup_fields(body["data"]["lines"]) == FIXTURE["publishedTable"]


def test_sample_consignment_returns_the_published_totals(client, consignment):
    totals = client.post(URL, json=consignment).json()["data"]["totals"]

    published = {k: v for k, v in FIXTURE["publishedTotals"].items() if k != "note"}
    assert totals == published


def test_line_order_and_numbers_survive(client, consignment):
    reordered = deepcopy(consignment)
    reordered["lines"].reverse()

    lines = client.post(URL, json=reordered).json()["data"]["lines"]

    assert [line["lineNo"] for line in lines] == [6, 5, 4, 3, 2, 1]


@pytest.mark.parametrize(
    ("path", "value"),
    [
        (("exchangeRate",), 0),
        (("freightUsd",), -1),
        (("lines",), []),
        (("lines", 0, "fobUsd"), 0),
        (("lines", 0, "hsCode"), "85176230"),
        (("lines", 0, "hsCode"), "٨٥١٧.٦٢.٣٠"),
        (("lines", 0, "fobUsd"), 1e30),
        (("freightUsd",), 1e30),
        (("insuranceUsd",), 1e30),
        (("exchangeRate",), 1e30),
        (("lines", 0, "rates", "cd"), -5),
        (("lines", 0, "rates", "cd"), "lots"),
    ],
)
def test_bad_input_is_a_clear_422_not_a_crash(client, consignment, path, value):
    broken = deepcopy(consignment)
    target = broken
    for key in path[:-1]:
        target = target[key]
    target[path[-1]] = value

    response = client.post(URL, json=broken)

    assert response.status_code == 422
    body = response.json()
    assert body["success"] is False
    assert str(path[-1]) in body["error"]


def test_engine_level_errors_reach_the_user_in_plain_words(client, consignment):
    tiny = deepcopy(consignment) | {"exchangeRate": 0.0001, "freightUsd": 0, "insuranceUsd": 0}
    tiny["lines"] = [tiny["lines"][0] | {"fobUsd": 0.01}]

    response = client.post(URL, json=tiny)

    assert response.status_code == 422
    assert response.json()["error"] == "The assessable value is less than one taka"


def test_duplicate_line_numbers_are_rejected(client, consignment):
    doubled = deepcopy(consignment)
    doubled["lines"][1]["lineNo"] = doubled["lines"][0]["lineNo"]

    response = client.post(URL, json=doubled)

    assert response.status_code == 422
    assert "line" in response.json()["error"].lower()


def test_largest_accepted_values_stay_exact_in_the_browser(client, consignment):
    # JavaScript loses whole numbers above 2**53.
    huge = deepcopy(consignment) | {"exchangeRate": 1000}
    huge["lines"] = [
        huge["lines"][0]
        | {"fobUsd": 1e9, "rates": {"cd": 25, "rd": 5, "sd": 500, "vat": 15, "at": 7.5, "ait": 5}}
    ]

    totals = client.post(URL, json=huge).json()["data"]["totals"]

    assert totals["avPlusTax"] < 2**53


def without_rates(consignment: dict) -> dict:
    slim = deepcopy(consignment)
    for line in slim["lines"]:
        del line["rates"]
    return slim


def test_code_alone_is_enough_to_get_the_published_result(client, consignment):
    data = client.post(URL, json=without_rates(consignment)).json()["data"]

    assert mockup_fields(data["lines"]) == FIXTURE["publishedTable"]
    assert data["totals"]["totalTax"] == 4_095_437
    assert {line["ratesSource"] for line in data["lines"]} == {"tariff"}


def test_given_rates_win_over_the_tariff(client, consignment):
    # The router "what if customs charges 15% VAT" case: 36.75% instead of 20.25%.
    what_if = without_rates(consignment)
    what_if["lines"][0]["rates"] = consignment["lines"][0]["rates"] | {"vat": 15}

    router = client.post(URL, json=what_if).json()["data"]["lines"][0]

    assert router["ttiPct"] == 36.75
    assert router["ratesSource"] == "given"


@pytest.mark.parametrize(
    ("code", "message"),
    [("9999.99.99", "not in the 2026-27 tariff"), ("1701.99.00", "by hand")],
)
def test_codes_we_cannot_price_are_refused_by_name(client, consignment, code, message):
    broken = without_rates(consignment)
    broken["lines"][2]["hsCode"] = code

    response = client.post(URL, json=broken)

    assert response.status_code == 422
    assert code in response.json()["error"]
    assert message in response.json()["error"]


def test_every_problem_line_is_named_at_once(client, consignment):
    broken = without_rates(consignment)
    broken["lines"][1]["hsCode"] = "1701.99.00"
    broken["lines"][4]["hsCode"] = "9999.99.99"

    error = client.post(URL, json=broken).json()["error"]

    assert "Line 2" in error
    assert "Line 5" in error
    assert "Line 1 " not in error


def test_given_rates_do_not_excuse_a_code_that_does_not_exist(client, consignment):
    typo = deepcopy(consignment)
    typo["lines"][0]["hsCode"] = "9999.99.99"

    assert client.post(URL, json=typo).status_code == 422


def test_minimum_value_goods_carry_a_warning(client, consignment):
    chocolate = without_rates(consignment)
    chocolate["lines"][0]["hsCode"] = "1806.31.00"

    lines = client.post(URL, json=chocolate).json()["data"]["lines"]

    assert "minimum" in lines[0]["valuationNote"]
    assert lines[1]["valuationNote"] is None
