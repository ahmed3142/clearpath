"""Reads an invoice with an OpenAI model, through OpenAI's SDK and structured outputs.

Model names and the request shape are from OpenAI's docs, read on 17 Dec 2026:
https://developers.openai.com/api/docs/models
https://developers.openai.com/api/docs/guides/structured-outputs
https://developers.openai.com/api/docs/guides/images-vision
https://developers.openai.com/api/docs/guides/prompt-caching
"""

from typing import TYPE_CHECKING, Any

from app.config import OPENAI_MODEL, READER_TIMEOUT
from app.extract.document import Document
from app.extract.prompt import (
    INSTRUCTIONS,
    REQUEST,
    answer_schema,
    image_base64,
    parse_answer,
    text_of,
)
from app.extract.schema import AnswerError, ReaderError, ReadResult, Usage

if TYPE_CHECKING:
    import httpx2

MAX_TOKENS = 16_000
EFFORT = "medium"
# "original" keeps a page at full size, as OpenAI advises for reading text. "high" shrinks an A4
# page of ours from 2,835 patches to 2,500. The docs list "original" for the GPT-5.4 to GPT-6
# models in their table, but that table leaves out gpt-6.2-sol and gpt-6-luna. If one of them
# answers HTTP 400, use "auto".
IMAGE_DETAIL = "original"
# Explicit mode with no breakpoint switches caching off. By default OpenAI caches every prompt
# and bills it at 1.25 times the input price, and no invoice is read twice.
NO_CACHE = {"mode": "explicit"}


class OpenAIReader:
    name = "openai"

    def __init__(
        self,
        model: str = OPENAI_MODEL,
        *,
        api_key: str | None = None,
        timeout: float = READER_TIMEOUT,
        http_client: "httpx2.Client | None" = None,
    ) -> None:
        self.model = model
        self.detail = IMAGE_DETAIL
        self._api_key = api_key
        self._timeout = timeout
        self._http_client = http_client

    def read(self, document: Document) -> ReadResult:
        import openai  # only when used: the API must start without it being set up

        try:
            # No retries: a failure is shown at once, and the backup reader takes over.
            client = openai.OpenAI(
                api_key=self._api_key,
                timeout=self._timeout,
                max_retries=0,
                http_client=self._http_client,
            )
            response = client.responses.create(
                model=self.model,
                max_output_tokens=MAX_TOKENS,
                instructions=INSTRUCTIONS,
                input=[{"role": "user", "content": _content(document, self.detail)}],
                prompt_cache_options=NO_CACHE,
                reasoning={"effort": EFFORT},
                text={
                    "format": {
                        "type": "json_schema",
                        "name": "commercial_invoice",
                        "strict": True,
                        "schema": answer_schema(),
                    }
                },
                store=False,  # the invoice is not kept for later calls
            )
        except openai.APITimeoutError as error:
            raise ReaderError("OpenAI did not answer in time.") from error
        except openai.APIConnectionError as error:
            raise ReaderError("OpenAI could not be reached.") from error
        except openai.APIStatusError as error:
            raise ReaderError(f"OpenAI refused the request (HTTP {error.status_code}).") from error
        except openai.OpenAIError as error:  # no key to use
            raise ReaderError("OpenAI is not set up on this server.") from error
        used = response.usage
        usage = Usage(
            response.model, used.input_tokens if used else 0, used.output_tokens if used else 0
        )
        if response.status == "incomplete":
            raise AnswerError("OpenAI's answer was cut off: the invoice is too long.", usage)
        parts = [p for item in response.output if item.type == "message" for p in item.content]
        if any(part.type == "refusal" for part in parts):
            raise AnswerError("OpenAI declined to read this document.", usage)
        return ReadResult(parse_answer(response.output_text, usage), usage)


def _content(document: Document, detail: str) -> list[dict[str, Any]]:
    content: list[dict[str, Any]] = []
    for page in document.pages:
        url = f"data:image/jpeg;base64,{image_base64(page)}"
        content.append({"type": "input_image", "image_url": url, "detail": detail})
        content.append({"type": "input_text", "text": text_of(page)})
    return [*content, {"type": "input_text", "text": REQUEST}]
