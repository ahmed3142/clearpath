from fastapi.testclient import TestClient

from app.main import create_app

client = TestClient(create_app())


def test_looks_up_one_code_with_its_total_tax():
    data = client.get("/v1/tariff/9405.11.00").json()["data"]

    assert data["code"] == "9405.11.00"
    assert data["description"]
    assert data["rates"] == {"cd": 25, "sd": 60, "vat": 15, "ait": 5, "rd": 5, "at": 7.5}
    assert data["ttiPct"] == 159.8
    assert data["manualReason"] is None
    assert data["valuationNote"] is None
    assert data["fiscalYear"] == "2026-27"
    assert data["fetchedOn"].startswith("2026-12-")


def test_manual_line_explains_itself_and_offers_no_rates():
    data = client.get("/v1/tariff/1701.99.00").json()["data"]

    assert data["rates"] is None
    assert data["ttiPct"] is None
    assert "by hand" in data["manualReason"]


def test_unknown_code_is_a_404():
    response = client.get("/v1/tariff/9999.99.99")

    assert response.status_code == 404
    assert response.json()["error"] == "HS 9999.99.99 is not in the 2026-27 tariff"


def test_malformed_code_is_a_422():
    assert client.get("/v1/tariff/router").status_code == 422
