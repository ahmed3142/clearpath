"""Building blocks for API models that match the frontend's TypeScript types."""

from decimal import Decimal
from typing import Annotated

from pydantic import BaseModel, ConfigDict, Field, PlainSerializer, StringConstraints
from pydantic.alias_generators import to_camel

# Exact decimals inside the API, plain JSON numbers on the wire.
JsonDecimal = Annotated[Decimal, PlainSerializer(float, return_type=float, when_used="json")]
Percent = Annotated[JsonDecimal, Field(ge=0, le=1000)]
# NBR's dotted 8-digit format, as in the First Schedule.
HsCode = Annotated[str, StringConstraints(pattern=r"^\d{4}\.\d{2}\.\d{2}$")]


class Contract(BaseModel):
    """camelCase in JSON, snake_case in Python."""

    model_config = ConfigDict(
        alias_generator=to_camel, populate_by_name=True, from_attributes=True, frozen=True
    )
