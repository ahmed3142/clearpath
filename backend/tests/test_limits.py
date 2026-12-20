"""Rate and size limits: who is counted, what is refused, and what the browser sees."""

import json

import pytest
from fastapi import APIRouter, FastAPI, Request
from fastapi.testclient import TestClient
from starlette.datastructures import Headers

import app.main as main
from app.config import Settings
from app.limits import DailyAllowance, RateLimiter, client_key

SITE = "https://clearpath.example"


def make_app(monkeypatch, **settings) -> FastAPI:
    """The real app with these settings, and a stand-in where the document reader's route is."""
    chosen = Settings(_env_file=None, allowed_origins=SITE, **settings)
    monkeypatch.setattr(main, "get_settings", lambda: chosen)
    monkeypatch.setattr(main, "extract_router", APIRouter())
    app = main.create_app()

    @app.post("/v1/extract")
    async def extract(request: Request) -> int:
        return len(await request.body())

    return app


def make_client(monkeypatch, **settings) -> TestClient:
    return TestClient(make_app(monkeypatch, **settings), headers={"Origin": SITE})


def assert_readable_by_the_site(response, status: int) -> None:
    assert response.status_code == status
    assert response.headers["access-control-allow-origin"] == SITE
    body = response.json()
    assert body["success"] is False
    assert body["data"] is None
    assert body["error"]


# Who is counted


def test_a_client_gets_its_requests_back_steadily():
    limiter = RateLimiter(per_minute=2)

    assert limiter.wait("a", now=0) == 0
    assert limiter.wait("a", now=0) == 0
    assert limiter.wait("a", now=0) == 30
    assert limiter.wait("a", now=29.5) == 0.5
    assert limiter.wait("a", now=30) == 0
    assert limiter.wait("a", now=30) == 30


def test_each_client_has_its_own_allowance():
    limiter = RateLimiter(per_minute=1)

    assert limiter.wait("a", now=0) == 0
    assert limiter.wait("b", now=0) == 0
    assert limiter.wait("a", now=0) == 60


def test_memory_stays_bounded_and_forgets_the_client_seen_longest_ago():
    limiter = RateLimiter(per_minute=1, max_clients=2)
    limiter.wait("a", now=0)
    limiter.wait("b", now=1)
    limiter.wait("a", now=2)
    limiter.wait("c", now=3)

    assert len(limiter) == 2
    assert limiter.wait("a", now=4) > 0  # still remembered
    assert limiter.wait("b", now=4) == 0  # forgotten, so it starts afresh


@pytest.mark.parametrize(
    ("peer", "trusted", "headers", "key"),
    [
        ("203.0.113.7", "", {}, "203.0.113.7"),
        # A forwarded address is only a claim until the owner says the host writes it.
        ("203.0.113.7", "", {"X-Forwarded-For": "198.51.100.1"}, "203.0.113.7"),
        ("10.0.0.1", "X-Forwarded-For", {"X-Forwarded-For": "198.51.100.1"}, "198.51.100.1"),
        # The client wrote the first address; the host's proxy added the last.
        ("10.0.0.1", "X-Forwarded-For", {"X-Forwarded-For": "1.1.1.1, 203.0.113.7"}, "203.0.113.7"),
        ("10.0.0.1", "X-Real-IP", {"X-Real-IP": "198.51.100.1"}, "198.51.100.1"),
        ("10.0.0.1", "X-Real-IP", {"X-Forwarded-For": "198.51.100.1"}, "10.0.0.1"),
        ("10.0.0.1", "X-Real-IP", {"X-Real-IP": "x" * 5000}, "10.0.0.1"),
        # One IPv6 customer holds a whole /64, so its addresses count as one client.
        ("2001:db8:1:2::1", "", {}, "2001:db8:1:2::"),
        ("2001:db8:1:2:3:4:5:6", "", {}, "2001:db8:1:2::"),
        ("::ffff:203.0.113.7", "", {}, "203.0.113.7"),
        ("testclient", "", {}, "unknown"),
        (None, "", {}, "unknown"),
    ],
)
def test_who_a_request_counts_for(peer, trusted, headers, key):
    client = None if peer is None else (peer, 50000)

    assert client_key(client, Headers(headers), trusted) == key


def test_a_repeated_header_counts_by_its_last_line():
    raw = [(b"x-forwarded-for", b"1.1.1.1"), (b"x-forwarded-for", b"203.0.113.7")]

    assert client_key(None, Headers(raw=raw), "X-Forwarded-For") == "203.0.113.7"


# Too many requests


def test_too_many_requests_get_a_429_the_site_can_read(monkeypatch):
    client = make_client(monkeypatch, requests_per_minute=2)
    for _ in range(2):
        assert client.get("/v1/permits/rules").status_code == 200

    response = client.get("/v1/permits/rules")

    assert_readable_by_the_site(response, 429)
    assert 1 <= int(response.headers["retry-after"]) <= 30
    assert response.headers["access-control-expose-headers"] == "Retry-After"
    assert f"{response.headers['retry-after']} seconds" in response.json()["error"]


def test_health_is_never_limited(monkeypatch):
    client = make_client(monkeypatch, requests_per_minute=1)

    assert [client.get("/health").status_code for _ in range(5)] == [200] * 5


def test_reading_documents_has_its_own_stricter_limit(monkeypatch):
    client = make_client(monkeypatch, requests_per_minute=5, extracts_per_minute=1)
    assert client.post("/v1/extract", content=b"x").status_code == 200

    assert_readable_by_the_site(client.post("/v1/extract", content=b"x"), 429)
    assert client.get("/v1/permits/rules").status_code == 200


def test_the_limits_leave_the_servers_own_start_and_stop_alone(monkeypatch):
    with make_client(monkeypatch) as client:
        assert client.get("/health").status_code == 200


def test_the_browsers_preflight_is_not_counted(monkeypatch):
    client = make_client(monkeypatch, requests_per_minute=1)
    for _ in range(3):
        asked = client.options(
            "/v1/boe/draft",
            headers={
                "Access-Control-Request-Method": "POST",
                "Access-Control-Request-Headers": "content-type",
            },
        )
        assert asked.status_code == 200

    assert client.get("/v1/permits/rules").status_code == 200


def test_a_made_up_address_does_not_get_round_the_limit(monkeypatch):
    client = make_client(monkeypatch, requests_per_minute=1)

    answers = [
        client.get("/v1/permits/rules", headers={"X-Forwarded-For": f"198.51.100.{n}"})
        for n in range(2)
    ]

    assert [answer.status_code for answer in answers] == [200, 429]


def test_people_behind_the_hosts_proxy_are_told_apart_once_its_header_is_trusted(monkeypatch):
    client = make_client(monkeypatch, requests_per_minute=1, client_ip_header="X-Real-IP")

    answers = [
        client.get("/v1/permits/rules", headers={"X-Real-IP": address})
        for address in ("198.51.100.1", "198.51.100.2", "198.51.100.1")
    ]

    assert [answer.status_code for answer in answers] == [200, 200, 429]


# Too large a body


def streamed(size: int):
    """A body sent in pieces, with no Content-Length."""
    return (b"x" * 1024 for _ in range(size // 1024))


def test_a_large_body_is_refused_before_it_is_read(monkeypatch):
    client = make_client(monkeypatch, max_body_kb=1)

    response = client.post("/v1/duty/calculate", content=b"x" * 1025)

    assert_readable_by_the_site(response, 413)
    assert "1 KB" in response.json()["error"]


def test_a_large_streamed_body_is_refused_too(monkeypatch):
    client = make_client(monkeypatch, max_body_kb=2)

    response = client.post("/v1/duty/calculate", content=streamed(3 * 1024))

    assert_readable_by_the_site(response, 413)


def test_a_streamed_body_within_the_limit_arrives_whole(monkeypatch):
    client = make_client(monkeypatch)

    assert client.post("/v1/extract", content=streamed(5 * 1024)).json() == 5 * 1024


def test_documents_may_be_larger_than_other_requests(monkeypatch):
    client = make_client(monkeypatch, max_body_kb=1, max_upload_mb=1)

    assert client.post("/v1/extract", content=b"x" * 1024 * 1024).status_code == 200
    for body in (b"x" * (1024 * 1024 + 1), streamed(1024 * 1024 + 1024)):
        response = client.post("/v1/extract", content=body)
        assert_readable_by_the_site(response, 413)
        assert "1 MB" in response.json()["error"]


def test_the_largest_consignment_the_api_takes_fits(monkeypatch):
    """100 lines of 500 Bangla letters, as the browser sends them."""
    lines = [{"lineNo": n, "description": "ক" * 500} for n in range(1, 101)]
    body = json.dumps({"lines": lines}, ensure_ascii=False).encode()

    response = make_client(monkeypatch).post("/v1/permits/check", content=body)

    assert response.status_code != 413


def test_settings_refuse_a_limit_of_nothing():
    for name in ("requests_per_minute", "extracts_per_minute", "max_body_kb", "max_upload_mb"):
        with pytest.raises(ValueError, match=name):
            Settings(_env_file=None, **{name: 0})


def test_paid_reads_are_capped_per_address_and_in_all_each_day():
    from datetime import date

    today, tomorrow = date(2026, 12, 21), date(2026, 12, 22)
    cap = DailyAllowance(total=3, per_client=2)
    assert [cap.take("a", today) for _ in range(3)] == [None, None, cap.take("a", today)]
    assert cap.take("a", today) == "Today's limit on AI reads from your network is reached."
    assert cap.take("b", today) is None
    assert cap.take("c", today) == "Today's limit on AI reads for this site is reached."
    assert cap.take("a", tomorrow) is None  # a new day starts again


def test_the_paid_read_counts_stay_bounded():
    from datetime import date

    cap = DailyAllowance(total=100, per_client=1, max_clients=2)
    day = date(2026, 12, 21)
    assert [cap.take(c, day) for c in "abc"] == [None, None, None]
    assert cap.take("c", day) is not None
    assert cap.take("a", day) is None  # forgotten, but the total still holds
