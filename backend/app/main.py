"""ClearPath API."""

from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from pydantic import BaseModel

from app.config import get_settings
from app.duty.routes import router as duty_router
from app.errors import InputError
from app.responses import ApiResponse, fail, ok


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
    app = FastAPI(title="ClearPath API", version=settings.version)
    app.add_middleware(
        CORSMiddleware,
        allow_origins=settings.origins,
        allow_methods=["GET", "POST", "PATCH", "DELETE"],
        allow_headers=["Authorization", "Content-Type"],
    )

    @app.exception_handler(RequestValidationError)
    def on_invalid_request(_: Request, error: RequestValidationError) -> JSONResponse:
        return JSONResponse(fail(describe(error)).model_dump(), status_code=422)

    @app.exception_handler(InputError)
    def on_input_error(_: Request, error: InputError) -> JSONResponse:
        return JSONResponse(fail(str(error)).model_dump(), status_code=422)

    app.include_router(duty_router)

    @app.get("/health")
    def health() -> ApiResponse[Health]:
        return ok(Health(status="ok", version=settings.version))

    return app


app = create_app()
