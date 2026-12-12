from fastapi.testclient import TestClient

from app.main import create_app


def test_health_reports_ok_and_version():
    response = TestClient(create_app()).get("/health")

    assert response.status_code == 200
    body = response.json()
    assert body["success"] is True
    assert body["data"]["status"] == "ok"
    assert body["data"]["version"]
