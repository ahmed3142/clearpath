"""Settings read from the environment. Nothing secret has a default."""

from functools import lru_cache
from typing import Annotated, Literal

from pydantic import Field, SecretStr
from pydantic_settings import BaseSettings, SettingsConfigDict

CLAUDE_MODEL = "claude-sonnet-5-5"
# OpenAI's mid-size model, to match Claude Sonnet. Its small one is gpt-6-luna.
OPENAI_MODEL = "gpt-6.2-sol"
READER_TIMEOUT = 60.0  # seconds

Limit = Annotated[int, Field(ge=1)]


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_prefix="CLEARPATH_", env_file=".env", extra="ignore")

    version: str = "0.1.0"
    # Comma-separated browser origins allowed to call the API.
    allowed_origins: str = "http://localhost:3000"
    # Who reads uploaded invoices. "auto": the provider whose key is set, else on this machine.
    reader: Literal["auto", "claude", "openai", "local"] = "auto"
    claude_model: str = CLAUDE_MODEL
    openai_model: str = OPENAI_MODEL
    reader_timeout: Annotated[float, Field(gt=0, le=300)] = READER_TIMEOUT
    # The providers' own variable names, with no CLEARPATH_ in front. Empty counts as not set.
    anthropic_api_key: SecretStr | None = Field(None, validation_alias="ANTHROPIC_API_KEY")
    openai_api_key: SecretStr | None = Field(None, validation_alias="OPENAI_API_KEY")

    # Per client address. People on one Wi-Fi often share one address, so leave room.
    requests_per_minute: Limit = 120
    extracts_per_minute: Limit = 10  # POST /v1/extract, counted apart from the rest
    # Paid AI reads a day (UTC), in all and per address. Past either, the offline reader answers.
    ai_reads_per_day: Limit = 150
    ai_reads_per_address_per_day: Limit = 15
    # The header in which the host's proxy writes the client's address, e.g. X-Real-IP.
    # Empty: no header is trusted. Name only one the proxy sets itself (docs/deploy.md).
    client_ip_header: str = ""
    # The largest request body: a whole document, and everything else.
    max_upload_mb: Limit = 12
    max_body_kb: Limit = 512
    # The token GET /metrics asks for, as "Authorization: Bearer <token>". Not set: no /metrics.
    metrics_token: SecretStr | None = None

    @property
    def origins(self) -> list[str]:
        return [o.strip() for o in self.allowed_origins.split(",") if o.strip()]


@lru_cache
def get_settings() -> Settings:
    return Settings()
