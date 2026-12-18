"""Opens an uploaded file in a process of its own, so that no file can take the server down.

PDFium and the image code run on whatever a stranger sends, cannot be interrupted, and take
memory by the page. The process has a time limit and, on Linux, a memory limit. It sees no keys,
and if memory runs out the system ends it rather than the server.

It gets the file's name as a line of JSON and then the file, and answers in JSON.
"""

import base64
import contextlib
import json
import logging
import os
import resource
import signal
import subprocess
import sys
from dataclasses import asdict
from pathlib import Path
from typing import Any, BinaryIO

from app.errors import InputError
from app.extract.document import Document, Page, load, shown_name
from app.extract.ocr import OcrError
from app.extract.words import Word

logger = logging.getLogger(__name__)

# The process's own work: opening, drawing and cleaning up the pages. It is CPU time, so a busy
# server does not make a good file fail. Tesseract is another process, with its own limit.
OPEN_SECONDS = 15.0
# For everything, by the clock, ten scanned pages included.
TOTAL_SECONDS = 60.0
# Address space, which is more than what is really used. Tesseract gets the same limit.
MEMORY = 900 * 1024**2
COMMAND = (sys.executable, "-m", "app.extract.worker")
BACKEND = Path(__file__).parents[2]
OOM_SCORE = Path("/proc/self/oom_score_adj")
# One thread each: more only fight over the one CPU a small server has.
ONE_THREAD = {"OMP_THREAD_LIMIT": "1", "OPENBLAS_NUM_THREADS": "1"}


def open_document(content: bytes, filename: str) -> Document:
    """The document's pages, or an InputError that says what is wrong with the file."""
    name = shown_name(filename)
    process = subprocess.Popen(
        [*COMMAND, str(OPEN_SECONDS)],
        stdin=subprocess.PIPE,
        stdout=subprocess.PIPE,
        stderr=subprocess.DEVNULL,  # it could quote the document
        cwd=BACKEND,
        env={"PATH": os.environ.get("PATH", os.defpath), **ONE_THREAD},
        start_new_session=True,  # so that Tesseract is ended with it
    )
    try:
        request = json.dumps(filename).encode() + b"\n" + content
        answer, _ = process.communicate(request, timeout=TOTAL_SECONDS)
    except subprocess.TimeoutExpired:
        raise InputError(_too_slow(name)) from None
    finally:
        _end(process)
    if process.returncode == -signal.SIGPROF:
        raise InputError(_too_slow(name))
    return _document(answer, process.returncode, name)


def _too_slow(name: str) -> str:
    return f"{name} took too long to open. Upload fewer pages, or a photo of the page."


def _end(process: subprocess.Popen[bytes]) -> None:
    if process.returncode != 0:
        with contextlib.suppress(ProcessLookupError, PermissionError):  # nothing left to end
            os.killpg(process.pid, signal.SIGKILL)
        process.wait()


def _document(answer: bytes, status: int, name: str) -> Document:
    try:
        result = json.loads(answer)
    except ValueError:
        result = {"crash": "no answer"}
    if "crash" in result:
        logger.warning("Opening a file failed: %s, exit status %s", result["crash"], status)
        raise InputError(
            f"{name} could not be opened: it is damaged or needs too much memory. "
            "Upload a smaller or simpler copy."
        )
    if "error" in result:
        kind = OcrError if result["status"] == OcrError.status_code else InputError
        raise kind(result["error"])
    return Document(tuple(_page(page) for page in result["pages"]))


def _page(page: dict[str, Any]) -> Page:
    words = tuple(Word(*word) for word in page.pop("words"))
    return Page(**page | {"image": base64.b64decode(page["image"]), "words": words})


# The process's own side


def main(source: BinaryIO, out: BinaryIO, seconds: float) -> None:
    _limit(seconds)
    filename = json.loads(source.readline())
    try:
        answer = {"pages": [_packed(page) for page in load(source.read(), filename).pages]}
    except InputError as error:
        answer = {"error": str(error), "status": error.status_code}
    except Exception as error:  # MemoryError among them
        answer = {"crash": type(error).__name__}
    out.write(json.dumps(answer).encode())


def _packed(page: Page) -> dict[str, Any]:
    words = [(word.text, word.x, word.y, word.w, word.h) for word in page.words]
    return asdict(page) | {"image": base64.b64encode(page.image).decode(), "words": words}


def _limit(seconds: float) -> None:
    # The system ends the process when the time is up, even in the middle of PDFium's own code.
    signal.setitimer(signal.ITIMER_PROF, seconds)
    os.nice(5)  # the server's other answers go first
    if sys.platform == "linux":  # macOS does not keep to a memory limit
        resource.setrlimit(resource.RLIMIT_AS, (MEMORY, MEMORY))
        with contextlib.suppress(OSError):
            OOM_SCORE.write_text("1000")


if __name__ == "__main__":  # pragma: no cover
    main(sys.stdin.buffer, sys.stdout.buffer, float(sys.argv[1]))
