import pytest
from fastapi.testclient import TestClient

import app.hs.routes as routes
from app.hs.suggest import Suggestion
from app.main import create_app

client = TestClient(create_app())
FIELDS = {
    "rank",
    "code",
    "description",
    "context",
    "shortDescription",
    "rates",
    "ttiPct",
    "manualReason",
    "modelRank",
    "modelScore",
    "keywordRank",
    "matchedWords",
    "reason",
}


def post(body: dict):
    return client.post("/v1/hs/suggest", json=body)


def line(number: int, text: str) -> dict:
    return {"lineNo": number, "description": text}


def test_the_real_model_finds_the_router_and_lamp_codes_with_tax_and_reasons():
    response = post(
        {"lines": [line(1, "WIFI6 DUAL BAND ROUTER, 4 ANTENNAS"), line(2, "LED BULB 9W E27")]}
    )

    assert response.status_code == 200
    data = response.json()["data"]
    assert data["model"] == "hs-bge-small-v1"
    assert "confirms every code" in data["note"]
    router, lamp = data["lines"]
    assert router["lineNo"] == 1
    assert [c["rank"] for c in router["candidates"]] == [1, 2, 3]
    assert set(router["candidates"][0]) == FIELDS
    assert any(c["code"].startswith("8517.62.") for c in router["candidates"])
    assert any(c["code"].startswith("8539.52.") for c in lamp["candidates"])
    assert all(c["ttiPct"] is not None for c in router["candidates"] if c["rates"])


class StubSuggester:
    def __init__(self, *codes: str, score: float | None = None) -> None:
        self.codes = codes
        self.score = score

    def suggest_many(self, texts, limit):
        rank = None if self.score is None else 1
        return [
            [
                Suggestion(code, rank, self.score, 1, (), "Keyword search only.")
                for code in self.codes[:limit]
            ]
            for _ in texts
        ]


def test_a_model_score_of_zero_is_still_a_score(monkeypatch):
    monkeypatch.setattr(routes, "get_suggester", lambda: StubSuggester("8517.62.30", score=0.0))

    candidate = post({"lines": [line(1, "router")]}).json()["data"]["lines"][0]["candidates"][0]

    assert candidate["modelScore"] == 0.0


def test_a_code_with_manual_duty_comes_without_rates_and_says_why(monkeypatch):
    monkeypatch.setattr(routes, "get_suggester", lambda: StubSuggester("1701.12.00"))

    candidate = post({"lines": [line(1, "raw cane sugar")]}).json()["data"]["lines"][0][
        "candidates"
    ][0]

    assert candidate["code"] == "1701.12.00"
    assert candidate["rates"] is None
    assert candidate["ttiPct"] is None
    assert candidate["manualReason"]
    assert candidate["modelRank"] is None
    assert candidate["modelScore"] is None


def test_a_heading_with_one_line_has_no_context(monkeypatch):
    monkeypatch.setattr(routes, "get_suggester", lambda: StubSuggester("6308.00.00"))

    candidate = post({"lines": [line(1, "needlework set")]}).json()["data"]["lines"][0][
        "candidates"
    ][0]

    assert candidate["context"] is None
    assert candidate["description"].startswith("Sets consisting of woven fabric")


def test_limit_sets_how_many_codes_come_back(monkeypatch):
    monkeypatch.setattr(routes, "get_suggester", lambda: StubSuggester(*["8517.62.30"] * 10))

    data = post({"lines": [line(1, "router")], "limit": 7}).json()["data"]

    assert len(data["lines"][0]["candidates"]) == 7


@pytest.mark.parametrize(
    "body",
    [
        {"lines": []},
        {"lines": [line(1, "   ")]},
        {"lines": [line(1, "x" * 501)]},
        {"lines": [line(0, "router")]},
        {"lines": [line(1, "router"), line(1, "modem")]},
        {"lines": [line(1, "router")], "limit": 0},
        {"lines": [line(1, "router")], "limit": 11},
        {"lines": [line(n, "router") for n in range(1, 102)]},
    ],
)
def test_bad_requests_are_refused(body):
    assert post(body).status_code == 422
