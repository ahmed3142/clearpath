from fastapi.testclient import TestClient

from app.main import create_app

client = TestClient(create_app())

ROUTER = {"lineNo": 1, "hsCode": "8517.62.30", "description": "WIFI6 DUAL BAND ROUTER"}
POWER_BANK = {"lineNo": 2, "hsCode": "8507.80.10", "description": "POWER BANK 10000MAH"}


def post(body: dict):
    return client.post("/v1/permits/check", json=body)


def test_flags_the_router_permit_in_the_frontend_shape():
    response = post({"lines": [ROUTER, POWER_BANK], "onFile": ["ccie-irc"]})

    assert response.status_code == 200
    data = response.json()["data"]
    checks = {check["id"]: check for check in data["checks"]}
    noc = checks["btrc-noc-radio"]
    assert noc["agencyShort"] == "BTRC"
    assert noc["agencyFull"] == "Bangladesh Telecommunication Regulatory Commission"
    assert noc["clpCode"] is None
    assert "3803" in noc["clpCodeNote"]
    assert noc["lines"] == [1]
    assert noc["status"] == "missing"
    assert noc["confidence"] == "required"
    assert noc["sources"][0].startswith("https://")
    assert noc["checkedOn"] == "2026-12-04"
    assert noc["conditions"] == []
    assert checks["ccie-irc"]["status"] == "on file"
    assert checks["none-found"]["lines"] == [2]
    assert data["rulesChecked"] >= 20
    assert "BTRC" in data["agenciesCovered"]


def test_lists_the_rules_for_review():
    data = client.get("/v1/permits/rules").json()["data"]

    router = next(rule for rule in data if rule["id"] == "btrc-noc-radio")
    assert router["agencyShort"] == "BTRC"
    assert router["scope"] == "line"
    assert "8517.62.30" in router["hsCodes"]
    assert router["sources"]


def test_a_code_not_in_the_tariff_is_refused():
    response = post({"lines": [{**ROUTER, "hsCode": "9999.99.99"}]})

    assert response.status_code == 422
    assert response.json()["error"] == "HS 9999.99.99 is not in the 2026-27 tariff"


def test_an_unknown_on_file_id_is_refused_by_name():
    response = post({"lines": [ROUTER], "onFile": ["btrc-noc-radi"]})

    assert response.status_code == 422
    assert "btrc-noc-radi" in response.json()["error"]


def test_duplicate_line_numbers_and_empty_requests_are_refused():
    assert post({"lines": [ROUTER, {**POWER_BANK, "lineNo": 1}]}).status_code == 422
    assert post({"lines": []}).status_code == 422


def test_an_overlong_description_is_refused():
    assert post({"lines": [{**ROUTER, "description": "X" * 501}]}).status_code == 422


def test_a_confirm_id_from_a_report_is_accepted_as_on_file():
    earbuds = {"lineNo": 2, "hsCode": "8518.30.00", "description": "TWS BT5.3 EARBUDS"}

    response = post({"lines": [ROUTER, earbuds], "onFile": ["btrc-enlistment-confirm"]})

    assert response.status_code == 200
    checks = {check["id"]: check for check in response.json()["data"]["checks"]}
    assert checks["btrc-enlistment"]["status"] == "on file"
    assert checks["btrc-enlistment-confirm"]["status"] == "on file"
