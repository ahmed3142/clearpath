"""Reads an invoice with Claude, through Anthropic's SDK and structured outputs."""

from typing import TYPE_CHECKING, Any

from app.config import CLAUDE_MODEL, READER_TIMEOUT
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

# Room for about 60 line items, and for the model's thinking.
MAX_TOKENS = 16_000
# Set, not left to the default, so a change of default cannot change cost or accuracy unseen.
EFFORT = "medium"


class ClaudeReader:
    name = "claude"

    def __init__(
        self,
        model: str = CLAUDE_MODEL,
        *,
        api_key: str | None = None,
        timeout: float = READER_TIMEOUT,
        http_client: "httpx2.Client | None" = None,
    ) -> None:
        self.model = model
        self._api_key = api_key
        self._timeout = timeout
        self._http_client = http_client

    def read(self, document: Document) -> ReadResult:
        import anthropic  # only when used: the API must start without it being set up

        try:
            # No retries: a failure is shown at once, and the backup reader takes over.
            client = anthropic.Anthropic(
                api_key=self._api_key,
                timeout=self._timeout,
                max_retries=0,
                http_client=self._http_client,
            )
            message = client.messages.create(
                model=self.model,
                max_tokens=MAX_TOKENS,
                system=INSTRUCTIONS,
                messages=[{"role": "user", "content": _content(document)}],
                output_config={
                    "effort": EFFORT,
                    "format": {"type": "json_schema", "schema": answer_schema()},
                },
            )
        except anthropic.APITimeoutError as error:
            raise ReaderError("Claude did not answer in time.") from error
        except anthropic.APIConnectionError as error:
            raise ReaderError("Claude could not be reached.") from error
        except anthropic.APIStatusError as error:
            raise ReaderError(f"Claude refused the request (HTTP {error.status_code}).") from error
        except (anthropic.AnthropicError, TypeError) as error:  # no key or sign-in to use
            raise ReaderError("Claude is not set up on this server.") from error
        usage = Usage(message.model, message.usage.input_tokens, message.usage.output_tokens)
        if message.stop_reason == "refusal":
            raise AnswerError("Claude declined to read this document.", usage)
        if message.stop_reason == "max_tokens":
            raise AnswerError("Claude's answer was cut off: the invoice is too long.", usage)
        answer = "".join(block.text for block in message.content if block.type == "text")
        return ReadResult(parse_answer(answer, usage), usage)


def _content(document: Document) -> list[dict[str, Any]]:
    content: list[dict[str, Any]] = []
    for page in document.pages:
        source = {"type": "base64", "media_type": "image/jpeg", "data": image_base64(page)}
        content.append({"type": "image", "source": source})
        content.append({"type": "text", "text": text_of(page)})
    return [*content, {"type": "text", "text": REQUEST}]
