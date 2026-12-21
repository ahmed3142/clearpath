"""ClearPath API."""

import hmac
import logging
from datetime import UTC, datetime

from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse, PlainTextResponse
from pydantic import BaseModel
from starlette.exceptions import HTTPException

from app.boe.routes import router as boe_router
from app.config import get_settings
from app.duty.routes import router as duty_router
from app.errors import InputError
from app.extract.routes import ai_allowance
from app.extract.routes import router as extract_router
from app.hs.routes import get_suggester
from app.hs.routes import router as hs_router
from app.limits import BodyLimitMiddleware, RateLimitMiddleware
from app.metrics import PATH as METRICS_PATH
from app.metrics import Metrics, MetricsMiddleware
from app.permits.routes import router as permits_router
from app.permits.rules import get_rules
from app.responses import ApiResponse, fail, ok
from app.tariff.routes import router as tariff_router
from app.tariff.store import get_tariff

logger = logging.getLogger(__name__)


def describe(error: RequestValidationError) -> str:
    """First validation problem as "where: what", without echoing the input back."""
    first = error.errors()[0]
    where = ".".join(str(part) for part in first["loc"] if part != "body")
    return f"{where}: {first['msg']}" if where else first["msg"]


class Health(BaseModel):
    status: str
    version: str


def create_app() -> FastAPI:
    settings = get_settings()
    get_tariff()  # fail at startup, not on the first request, if the data is bad
    get_rules()  # the same for the permit rules
    get_suggester()  # and for the HS model, its vectors and the keyword index
    app = FastAPI(title="ClearPath API", version=settings.version)
    # The last one added runs first: CORS goes around the limits, so the site can read a 429 or 413.
    app.add_middleware(BodyLimitMiddleware, settings=settings)
    app.add_middleware(RateLimitMiddleware, settings=settings)
    app.add_middleware(
        CORSMiddleware,
        allow_origins=settings.origins,
        allow_methods=["GET", "POST", "PATCH", "DELETE"],
        allow_headers=["Authorization", "Content-Type"],
        expose_headers=["Retry-After"],
    )
    # Outermost, so it also times and counts what the limits refuse.
    app.state.metrics = Metrics()
    app.add_middleware(MetricsMiddleware, metrics=app.state.metrics)

    @app.exception_handler(RequestValidationError)
    def on_invalid_request(_: Request, error: RequestValidationError) -> JSONResponse:
        return JSONResponse(fail(describe(error)).model_dump(), status_code=422)

    @app.exception_handler(InputError)
    def on_input_error(_: Request, error: InputError) -> JSONResponse:
        return JSONResponse(fail(str(error)).model_dump(), status_code=error.status_code)

    @app.exception_handler(HTTPException)
    def on_http_error(_: Request, error: HTTPException) -> JSONResponse:
        return JSONResponse(
            fail(str(error.detail)).model_dump(),
            status_code=error.status_code,
            headers=error.headers,
        )

    @app.exception_handler(Exception)
    def on_crash(request: Request, error: Exception) -> JSONResponse:
        logger.error("Unhandled error on %s %s", request.method, request.url.path, exc_info=error)
        message = "Something went wrong on our side. Please try again."
        return JSONResponse(fail(message).model_dump(), status_code=500)

    app.include_router(duty_router)
    app.include_router(tariff_router)
    app.include_router(permits_router)
    app.include_router(hs_router)
    app.include_router(boe_router)
    app.include_router(extract_router)

    @app.get("/health")
    def health() -> ApiResponse[Health]:
        return ok(Health(status="ok", version=settings.version))

    @app.get(METRICS_PATH, include_in_schema=False)
    def metrics(request: Request) -> PlainTextResponse:
        token = settings.metrics_token.get_secret_value() if settings.metrics_token else ""
        if not token:
            raise HTTPException(404, "Not Found")
        given = request.headers.get("authorization", "")
        if not hmac.compare_digest(given.encode(), f"Bearer {token}".encode()):
            raise HTTPException(401, "A valid token is needed.", {"WWW-Authenticate": "Bearer"})
        allowance = ai_allowance(settings)
        text = app.state.metrics.render(
            settings.version, allowance.used(datetime.now(UTC).date()), allowance.total
        )
        return PlainTextResponse(text, media_type="text/plain; version=0.0.4; charset=utf-8")

    return app


app = create_app()
