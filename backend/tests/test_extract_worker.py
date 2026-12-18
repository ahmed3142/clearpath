"""Opening a file in a process of its own: what it may use, and what happens when it goes wrong."""

import io
import json
import logging
import os
import signal
import subprocess
import sys
import threading
import time

import pytest

from app.errors import InputError
from app.extract import worker
from app.extract.document import load
from app.extract.ocr import OcrError
from app.extract.worker import open_document
from tests.extract_sample import invoice, pdf


def slow_pdf() -> bytes:
    """A small file that keeps PDFium drawing for minutes: 200,000 page-sized shapes."""
    shapes = b"0.5 g " + b"0 0 m 595 842 l 595 0 l 0 842 l h f* " * 200_000
    return pdf([[(40, 60, "hello")]], drawing=shapes)


def test_the_process_gives_the_same_pages():
    assert open_document(invoice(), "invoice.pdf") == load(invoice())


def test_a_file_that_hangs_pdfium_is_stopped_and_the_next_one_is_read(monkeypatch):
    monkeypatch.setattr(worker, "OPEN_SECONDS", 1)
    start = time.monotonic()
    with pytest.raises(InputError, match=r"“slow.pdf” took too long to open"):
        open_document(slow_pdf(), "slow.pdf")
    assert time.monotonic() - start < 10

    assert len(open_document(invoice(), "").pages) == 1


def test_the_whole_job_has_a_limit_too(monkeypatch):
    started = []
    real = subprocess.Popen

    def keep(*args, **kwargs):
        started.append(real(*args, **kwargs))
        return started[-1]

    monkeypatch.setattr(worker.subprocess, "Popen", keep)
    monkeypatch.setattr(worker, "TOTAL_SECONDS", 0.5)
    with pytest.raises(InputError, match="took too long"):
        open_document(slow_pdf(), "")
    assert started[0].returncode == -signal.SIGKILL


@pytest.mark.parametrize(
    "ending", ["import os; os.kill(os.getpid(), 9)", "raise SystemExit(1)", "print('not json')"]
)
def test_a_process_that_dies_is_a_clear_message(monkeypatch, caplog, ending):
    monkeypatch.setattr(worker, "COMMAND", (sys.executable, "-c", ending))
    with (
        caplog.at_level(logging.WARNING),
        pytest.raises(InputError, match="could not be opened: it is damaged or needs too much"),
    ):
        open_document(invoice(), "secret-name.pdf")
    assert "secret-name" not in caplog.text


def test_the_process_sees_no_keys(monkeypatch):
    monkeypatch.setenv("ANTHROPIC_API_KEY", "sk-not-a-real-key")
    show = (
        "import json, os, sys; print(json.dumps({'error': str(dict(os.environ)), 'status': 422}))"
    )
    monkeypatch.setattr(worker, "COMMAND", (sys.executable, "-c", show))
    with pytest.raises(InputError) as caught:
        open_document(b"", "")
    assert "PATH" in str(caught.value)
    assert "ANTHROPIC" not in str(caught.value)


def test_the_process_loads_neither_the_api_nor_the_hs_model():
    show = "import app.extract.worker, sys; print(*sys.modules)"
    run = subprocess.run([sys.executable, "-c", show], capture_output=True, text=True, check=True)
    loaded = set(run.stdout.split())
    assert "app.extract.document" in loaded
    assert not loaded & {"app.main", "app.hs.encoder", "onnxruntime", "fastapi", "anthropic"}


def test_errors_keep_their_message_and_status(monkeypatch):
    with pytest.raises(InputError, match=r"^“a\.pdf” is empty\.$"):
        open_document(b"", "a.pdf")

    monkeypatch.setenv("PATH", "/nowhere")
    with pytest.raises(OcrError, match="cannot read scans") as caught:
        open_document(pdf([[(40, 60, "Received 3")]]), "")
    assert caught.value.status_code == 503


# The process's own side, run here so that its code is tested line by line.


@pytest.fixture
def limits(monkeypatch):
    """Records what the process would set for itself, without setting it on the test run."""
    calls = {}
    monkeypatch.setattr(worker.os, "nice", lambda by: calls.update(nice=by))
    monkeypatch.setattr(worker.resource, "setrlimit", lambda what, pair: calls.update({what: pair}))
    monkeypatch.setattr(worker.signal, "setitimer", lambda which, s: calls.update({which: s}))
    return calls


def run(content: bytes, name: str = "") -> dict:
    out = io.BytesIO()
    worker.main(io.BytesIO(json.dumps(name).encode() + b"\n" + content), out, seconds=3)
    return json.loads(out.getvalue())


def test_it_limits_itself_before_it_opens_anything(limits, monkeypatch, tmp_path):
    monkeypatch.setattr(worker, "OOM_SCORE", tmp_path / "oom_score_adj")
    monkeypatch.setattr(worker.sys, "platform", "linux")
    assert len(run(invoice())["pages"]) == 1
    assert limits["nice"] > 0
    assert limits[signal.ITIMER_PROF] == 3
    assert limits[worker.resource.RLIMIT_AS] == (worker.MEMORY, worker.MEMORY)
    assert (tmp_path / "oom_score_adj").read_text() == "1000"


def test_a_mac_has_no_memory_limit_to_set(limits, monkeypatch):
    monkeypatch.setattr(worker.sys, "platform", "darwin")
    assert run(b"", "x.pdf") == {"error": "“x.pdf” is empty.", "status": 422}
    assert worker.resource.RLIMIT_AS not in limits


def test_a_crash_tells_its_kind_and_nothing_else(limits, monkeypatch):
    def crash(*_):
        raise MemoryError("with a piece of the document")

    monkeypatch.setattr(worker, "load", crash)
    assert run(invoice()) == {"crash": "MemoryError"}


def test_no_process_is_left_behind():
    open_document(invoice(), "")
    with pytest.raises(ChildProcessError):
        os.waitpid(-1, os.WNOHANG)


def test_a_busy_server_does_not_make_a_good_file_fail(monkeypatch):
    """The time counted is the process's own work, not how long it had to wait for the CPU."""
    real = subprocess.Popen

    def paused(*args, **kwargs):
        process = real(*args, **kwargs)
        process.send_signal(signal.SIGSTOP)
        threading.Timer(1.5, process.send_signal, [signal.SIGCONT]).start()
        return process

    monkeypatch.setattr(worker.subprocess, "Popen", paused)
    monkeypatch.setattr(worker, "OPEN_SECONDS", 1)
    assert len(open_document(invoice(), "").pages) == 1
