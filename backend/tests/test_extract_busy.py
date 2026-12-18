"""Several documents at once: opened one by one, and the rest of the API stays quick."""

import asyncio
import threading
import time

import httpx2
import pytest

from app.config import Settings
from app.extract import routes
from app.extract.document import load
from app.main import create_app
from tests.extract_sample import invoice

CONTENT = invoice()
PAGES = load(CONTENT)
FILES = {"file": ("invoice.pdf", CONTENT)}


@pytest.fixture(autouse=True)
def fresh(monkeypatch):
    monkeypatch.setattr(routes, "get_settings", lambda: Settings(_env_file=None, reader="local"))
    monkeypatch.setattr(routes, "_gates", routes.Gates())


def together(*requests):
    """Sends all the requests at once to one running API."""

    async def send():
        transport = httpx2.ASGITransport(create_app())
        async with httpx2.AsyncClient(transport=transport, base_url="http://api") as client:
            return await asyncio.gather(*(request(client) for request in requests))

    return asyncio.run(send())


def upload(client):
    return client.post("/v1/extract", files=FILES)


def slow_open(monkeypatch, seconds: float) -> list[int]:
    """Opening takes this long. Gives how many were open at once, each time one began."""
    now, seen, lock = [0], [], threading.Lock()

    def open_document(*_):
        with lock:
            now[0] += 1
            seen.append(now[0])
        time.sleep(seconds)
        with lock:
            now[0] -= 1
        return PAGES

    monkeypatch.setattr(routes, "open_document", open_document)
    return seen


def test_documents_are_opened_one_at_a_time(monkeypatch):
    seen = slow_open(monkeypatch, 0.1)
    answers = together(*[upload] * 4)
    assert [answer.status_code for answer in answers] == [200] * 4
    assert seen == [1] * 4


def test_waiting_too_long_is_a_clear_503(monkeypatch):
    slow_open(monkeypatch, 0.5)
    monkeypatch.setattr(routes, "WAIT_SECONDS", 0.1)
    answers = together(upload, upload)
    assert sorted(answer.status_code for answer in answers) == [200, 503]
    (busy,) = [answer for answer in answers if answer.status_code == 503]
    assert busy.json()["error"] == (
        "The document reader is busy with other uploads. Please try again in a minute."
    )
    assert together(upload)[0].status_code == 200  # the turn was given back


def test_a_failed_upload_gives_its_turn_back():
    async def bad(client):
        return await client.post("/v1/extract", files={"file": ("a.txt", b"hello")})

    answers = together(bad, bad, upload)
    assert [answer.status_code for answer in answers] == [422, 422, 200]


def test_many_waiting_uploads_do_not_slow_the_other_endpoints(monkeypatch):
    """More uploads than the server has threads for the other endpoints."""
    slow_open(monkeypatch, 1)
    monkeypatch.setattr(routes, "WAIT_SECONDS", 0.5)
    took = []

    async def health(client):
        await asyncio.sleep(0.3)
        start = time.monotonic()
        answer = await client.get("/health")
        took.append(time.monotonic() - start)
        return answer

    monkeypatch.setenv("CLEARPATH_EXTRACTS_PER_MINUTE", "100")
    answers = together(*[upload] * 60, health)
    assert answers[-1].status_code == 200
    assert took[0] < 0.2


def test_only_so_many_documents_are_held_at_once(monkeypatch):
    """A slow AI reader must not fill the memory with other people's pages."""
    monkeypatch.setattr(routes, "WAIT_SECONDS", 0.1)
    monkeypatch.setattr(routes, "open_document", lambda *_: PAGES)
    real = routes.read_document
    monkeypatch.setattr(routes, "read_document", lambda *a, **k: time.sleep(0.6) or real(*a, **k))
    answers = together(*[upload] * (routes.MAX_DOCUMENTS + 2))
    codes = [answer.status_code for answer in answers]
    assert (codes.count(200), codes.count(503)) == (routes.MAX_DOCUMENTS, 2)
