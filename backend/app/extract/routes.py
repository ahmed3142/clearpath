"""POST /v1/extract: an invoice PDF or photo in, its fields with their places on the page out."""

import asyncio
from collections.abc import AsyncIterator, Callable
from concurrent.futures import ThreadPoolExecutor
from contextlib import asynccontextmanager
from functools import partial
from typing import Annotated

from fastapi import APIRouter, File, UploadFile

from app.config import Settings, get_settings
from app.errors import InputError
from app.extract.claude import ClaudeReader
from app.extract.document import MAX_BYTES
from app.extract.local import LocalReader
from app.extract.openai_reader import OpenAIReader
from app.extract.schema import DocumentReader
from app.extract.service import ExtractOut, read_document
from app.extract.worker import open_document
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
    file: Annotated[UploadFile, File(description="One commercial invoice: PDF, PNG or JPEG")],
) -> ApiResponse[ExtractOut]:
    gates, filename = _gates, file.filename or ""
    async with _turn(gates.documents):
        async with _turn(gates.opening):
            content = await file.read(MAX_BYTES + 1)  # enough to tell that it is too large
            document = await gates.run(open_document, content, filename)
        reader = choose_reader(get_settings())
        return ok(await gates.run(read_document, document, reader, backup=LocalReader()))
