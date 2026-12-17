from fastapi.testclient import TestClient

from app.main import create_app
from app.tariff.store import get_tariff
from tests.boe_sample import sample_body, with_line, with_part

client = TestClient(create_app())

ALL_PERMITS = ["ccie-irc", "bank-lc-lca", "btrc-noc-radio", "btrc-enlistment", "bsti-led-lamp"]


def post(body: dict):
    return client.post("/v1/boe/draft", json=body)


def test_the_sample_is_drafted_but_not_ready_to_file():
    response = post(sample_body())

    assert response.status_code == 200
    data = response.json()["data"]
    assert data["totalTaxBdt"] == 4_095_437
    assert data["provisional"] is False
    assert data["readyToFile"] is False
    assert data["checks"][0] == {
        "id": "permits",
        "title": "Required permits are not on file",
        "result": "fail",
        "detail": data["checks"][0]["detail"],
        "lines": [1, 2, 3, 6],
        "sadBoxes": ["44"],
        "source": data["checks"][0]["source"],
    }
    assert data["draft"]["formSource"].startswith("https://")
    assert data["draft"]["items"][0]["boxes"][0]["parts"][0] == {
        "label": "Marks and numbers",
        "value": "DDL/CTG C/NO. 1-60",
    }
    assert data["draft"]["items"][0]["taxes"][0] == {
        "type": "CD",
        "taxBase": 2208422,
        "ratePct": 10,
        "amount": 220842,
        "mp": "",
    }
    permits = {check["id"]: check["status"] for check in data["permits"]["checks"]}
    assert permits["btrc-noc-radio"] == "missing"
    assert permits["ccie-irc"] == "on file"


def test_with_every_permit_on_file_only_warnings_remain():
    data = post(sample_body(onFile=ALL_PERMITS)).json()["data"]

    assert data["readyToFile"] is True
    assert {check["result"] for check in data["checks"]} == {"warn", "pass"}


def test_changing_a_code_updates_tax_permits_and_checks():
    before = post(sample_body(onFile=ALL_PERMITS)).json()["data"]

    # The LED bulb as a ceiling fitting: a different tax, and no BSTI lamp permit.
    after = post(with_line(3, hsCode="9405.11.00")).json()["data"]

    assert after["draft"]["items"][2]["taxTotal"] != before["draft"]["items"][2]["taxTotal"]
    assert after["totalTaxBdt"] != before["totalTaxBdt"]
    lamp = [c for c in after["permits"]["checks"] if c["id"] == "bsti-led-lamp"]
    assert lamp == []


def test_a_tax_worked_out_by_hand_blocks_filing():
    manual = next(line for line in get_tariff().lines if line.manual_reason)

    data = post(with_line(5, hsCode=manual.code) | {"onFile": ALL_PERMITS}).json()["data"]

    assert data["provisional"] is True
    assert data["readyToFile"] is False
    assert data["draft"]["items"][4]["taxes"] == []
    assert data["draft"]["items"][4]["taxTotal"] is None


def test_an_unconfirmed_code_is_provisional_and_blocks_filing():
    data = post(with_line(4, hsConfirmed=False) | {"onFile": ALL_PERMITS}).json()["data"]

    assert data["provisional"] is True
    assert data["readyToFile"] is False
    assert data["checks"][0]["id"] == "hs-confirmed"


def test_bad_bodies_are_refused_with_the_field_named():
    no_lines = post(sample_body(lines=[]))
    bad_bin = post(with_part("importer", bin="123"))
    twice = post(with_line(2, lineNo=1))
    confirmed_without_code = post(with_line(1, hsCode=None))

    assert no_lines.status_code == 422
    assert no_lines.json()["error"].startswith("lines:")
    assert bad_bin.status_code == 422
    assert bad_bin.json()["error"].startswith("importer.bin:")
    assert twice.status_code == 422
    assert confirmed_without_code.status_code == 422


def test_amounts_beyond_cents_and_unknown_terms_are_refused():
    cases = {
        "invoice.freightUsd": with_part("invoice", freightUsd="100.005"),
        "invoice.incoterm": with_part("invoice", incoterm="C&F"),
        "lines.0.fobUsd": with_line(1, fobUsd="1E-999999"),
        "lines.0.packages": with_line(1, packages=10**12),
        "declarationType": sample_body(declarationType=" "),
    }

    for field, body in cases.items():
        response = post(body)
        assert response.status_code == 422, field
        assert response.json()["error"].startswith(f"{field}:"), field


def test_an_unknown_document_id_is_refused_by_name():
    response = post(sample_body(onFile=["btrc-noc-radi"]))

    assert response.status_code == 422
    assert "btrc-noc-radi" in response.json()["error"]
