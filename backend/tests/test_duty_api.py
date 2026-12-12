"""The API must return what the screens already know how to draw."""

import json
from copy import deepcopy
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

from app.main import create_app

FIXTURE = json.loads((Path(__file__).parent / "fixtures" / "mockup_duty.json").read_text())
URL = "/v1/duty/calculate"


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
    assert body["data"]["lines"] == FIXTURE["publishedTable"]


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
