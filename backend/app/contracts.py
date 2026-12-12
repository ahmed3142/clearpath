"""Building blocks for API models that match the frontend's TypeScript types."""

from decimal import Decimal
from typing import Annotated

from pydantic import BaseModel, ConfigDict, Field, PlainSerializer, StringConstraints
from pydantic.alias_generators import to_camel

# Exact decimals inside the API, plain JSON numbers on the wire.
JsonDecimal = Annotated[Decimal, PlainSerializer(float, return_type=float, when_used="json")]
Percent = Annotated[JsonDecimal, Field(ge=0, le=1000)]
# Far above any real consignment, and low enough that every taka figure stays exact in
# a browser, where whole numbers above 2**53 are silently rounded.
MAX_USD = 1_000_000_000
MAX_EXCHANGE_RATE = 1_000
Usd = Annotated[JsonDecimal, Field(ge=0, le=MAX_USD)]
PositiveUsd = Annotated[JsonDecimal, Field(gt=0, le=MAX_USD)]
ExchangeRate = Annotated[JsonDecimal, Field(gt=0, le=MAX_EXCHANGE_RATE)]
# NBR's dotted 8-digit format, as in the First Schedule.
HsCode = Annotated[str, StringConstraints(pattern=r"^[0-9]{4}\.[0-9]{2}\.[0-9]{2}$")]


class Contract(BaseModel):
    """camelCase in JSON, snake_case in Python."""

    model_config = ConfigDict(
        alias_generator=to_camel, populate_by_name=True, from_attributes=True, frozen=True
    )
