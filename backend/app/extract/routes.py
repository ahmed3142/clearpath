"""POST /v1/extract: an invoice PDF or photo in, its fields with their places on the page out."""

import asyncio
from collections.abc import AsyncIterator, Callable
from concurrent.futures import ThreadPoolExecutor
from contextlib import asynccontextmanager
from datetime import UTC, datetime
from functools import partial
from typing import Annotated

from fastapi import APIRouter, File, Request, UploadFile

from app.config import Settings, get_settings
from app.errors import InputError
from app.extract.claude import ClaudeReader
from app.extract.document import MAX_BYTES, Document
from app.extract.local import LocalReader
from app.extract.openai_reader import OpenAIReader
from app.extract.schema import DocumentReader, ReaderError, ReadResult
from app.extract.service import ExtractOut, read_document
from app.extract.worker import open_document
from app.limits import DailyAllowance, client_key
from app.responses import ApiResponse, ok

router = APIRouter(prefix="/v1", tags=["extract"])

# How long an upload waits for its turn before it is told to try again.
WAIT_SECONDS = 20.0
# Documents in memory at once. Opening one takes the most memory, so that is one at a time; the
# rest wait for an AI reader to answer.
MAX_DOCUMENTS = 4


class BusyError(InputError):
    """Too many uploads at once."""

    status_code = 503


class Gates:
    """Who may go on. The waiting is done without a thread, and the work in threads of its own,
    so that uploads never take the threads the other endpoints run in."""

    def __init__(self) -> None:
        self.documents = asyncio.Semaphore(MAX_DOCUMENTS)
        self.opening = asyncio.Semaphore(1)
        self._threads = ThreadPoolExecutor(MAX_DOCUMENTS, thread_name_prefix="extract")

    async def run[**P, T](self, work: Callable[P, T], *args: P.args, **kwargs: P.kwargs) -> T:
        loop = asyncio.get_running_loop()
        return await loop.run_in_executor(self._threads, partial(work, *args, **kwargs))


_gates = Gates()


@asynccontextmanager
async def _turn(gate: asyncio.Semaphore) -> AsyncIterator[None]:
    try:
        await asyncio.wait_for(gate.acquire(), WAIT_SECONDS)
    except TimeoutError as error:
        raise BusyError(
            "The document reader is busy with other uploads. Please try again in a minute."
        ) from error
    try:
        yield
    finally:
        gate.release()


class UsedUp:
    """Stands in for an AI reader once the day's allowance is used: the backup reads instead."""

    def __init__(self, name: str, reason: str) -> None:
        self.name = name
        self.reason = reason

    def read(self, document: Document) -> ReadResult:
        raise ReaderError(self.reason)


_allowance: DailyAllowance | None = None


def ai_allowance(settings: Settings) -> DailyAllowance:
    """One allowance for this process, made again if the settings change."""
    global _allowance
    total, each = settings.ai_reads_per_day, settings.ai_reads_per_address_per_day
    if _allowance is None or (_allowance.total, _allowance.per_client) != (total, each):
        _allowance = DailyAllowance(total, each)
    return _allowance


def allowed_reader(settings: Settings, request: Request) -> DocumentReader:
    """The reader the settings name, unless it is a paid one and today's allowance is used."""
    reader = choose_reader(settings)
    if reader.name == "local":
        return reader
    client = client_key(request.client, request.headers, settings.client_ip_header)
    reason = ai_allowance(settings).take(client, datetime.now(UTC).date())
    return reader if reason is None else UsedUp(reader.name, reason)


def choose_reader(settings: Settings) -> DocumentReader:
    """The reader the settings name. "auto" takes the provider whose key is set, Claude first."""
    claude_key = settings.anthropic_api_key
    openai_key = settings.openai_api_key
    name = settings.reader
    if name == "auto":
        name = "claude" if claude_key else "openai" if openai_key else "local"
    if name == "claude":
        key = claude_key.get_secret_value() if claude_key else None
        return ClaudeReader(settings.claude_model, api_key=key, timeout=settings.reader_timeout)
    if name == "openai":
        key = openai_key.get_secret_value() if openai_key else None
        return OpenAIReader(settings.openai_model, api_key=key, timeout=settings.reader_timeout)
    return LocalReader()


@router.post("/extract")
async def extract_invoice(
    request: Request,
    file: Annotated[UploadFile, File(description="One commercial invoice: PDF, PNG or JPEG")],
) -> ApiResponse[ExtractOut]:
    gates, filename = _gates, file.filename or ""
    async with _turn(gates.documents):
        async with _turn(gates.opening):
            content = await file.read(MAX_BYTES + 1)  # enough to tell that it is too large
            document = await gates.run(open_document, content, filename)
        reader = allowed_reader(get_settings(), request)
        extraction = await gates.run(read_document, document, reader, backup=LocalReader())
    metrics = getattr(request.app.state, "metrics", None)
    if metrics is not None:
        fell_back = any(issue.code == "backup-reader" for issue in extraction.issues)
        reason = "daily_limit" if isinstance(reader, UsedUp) else "error"
        metrics.record_read(extraction.reader, reason if fell_back else None)
    return ok(extraction)
