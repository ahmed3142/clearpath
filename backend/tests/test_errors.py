"""Every failure uses the same envelope, and none of them leak internals."""

from fastapi.testclient import TestClient

from app.main import create_app


def test_unknown_path_uses_the_envelope():
    response = TestClient(create_app()).get("/nope")

    assert response.status_code == 404
    assert response.json() == {"success": False, "data": None, "error": "Not Found"}


def test_wrong_method_uses_the_envelope():
    response = TestClient(create_app()).put("/health")

    assert response.status_code == 405
    assert response.json()["success"] is False
    assert "GET" in response.headers["allow"]


def test_unexpected_crash_is_logged_but_not_shown(caplog):
    app = create_app()

    @app.get("/boom")
    def boom() -> None:
        raise RuntimeError("secret connection string")

    response = TestClient(app, raise_server_exceptions=False).get("/boom")

    assert response.status_code == 500
    body = response.json()
    assert body["success"] is False
    assert "secret" not in response.text
    assert "secret connection string" in caplog.text
