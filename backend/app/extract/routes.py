"""POST /v1/extract: an invoice PDF or photo in, its fields with their places on the page out."""

from typing import Annotated

from fastapi import APIRouter, File, UploadFile

from app.config import Settings, get_settings
from app.extract.claude import ClaudeReader
from app.extract.document import MAX_BYTES
from app.extract.local import LocalReader
from app.extract.openai_reader import OpenAIReader
from app.extract.schema import DocumentReader
from app.extract.service import ExtractOut, extract
from app.responses import ApiResponse, ok

router = APIRouter(prefix="/v1", tags=["extract"])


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


# A plain function, so FastAPI runs its slow work in a thread and not on the event loop.
@router.post("/extract")
def extract_invoice(
    file: Annotated[UploadFile, File(description="One commercial invoice: PDF, PNG or JPEG")],
) -> ApiResponse[ExtractOut]:
    content = file.file.read(MAX_BYTES + 1)  # enough to tell that it is too large
    reader = choose_reader(get_settings())
    return ok(extract(content, file.filename or "", reader, backup=LocalReader()))
