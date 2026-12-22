from uuid import uuid4
from http import HTTPStatus
import logging

from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from starlette.exceptions import HTTPException as StarletteHTTPException
from sqlalchemy.exc import SQLAlchemyError

from src.config import database
from src.config.settings import frontend_origin
from src.controllers import (
    acceso_controller, auditoria_controller, auth_controller, cliente_controller,
    filtros_controller, portal_controller, sesion_controller, usuario_controller, maquina_controller, contrato_controller,
)
from src.models.base import Base
from src.repositories import persistence
from src.services.auditoria_service import correlation_id
from src.errors import error_response
from src.errors import AppError
from src.core import error_codes as errors
from src.schemas.responses import ErrorResponse, StatusResponse, ValidationDetail
from src.controllers.validation import validation_message

logger = logging.getLogger(__name__)
SAFE_METHODS = frozenset({"GET", "HEAD", "OPTIONS"})

app = FastAPI(
    title="Ascensores Hub API", version="0.2.0",
    responses={code: {"model": ErrorResponse} for code in (400, 401, 403, 404, 405, 409, 422, 500, 503)},
)
app.include_router(auth_controller.router, prefix="/api/v1")
app.include_router(usuario_controller.router, prefix="/api/v1")
app.include_router(cliente_controller.router, prefix="/api/v1")
app.include_router(acceso_controller.router, prefix="/api/v1")
app.include_router(sesion_controller.router, prefix="/api/v1")
app.include_router(auditoria_controller.router, prefix="/api/v1")
app.include_router(portal_controller.router, prefix="/api/v1")
app.include_router(maquina_controller.router, prefix="/api/v1")
app.include_router(contrato_controller.router, prefix="/api/v1")
app.include_router(filtros_controller.router, prefix="/api/v1")


@app.middleware("http")
async def request_context(request: Request, call_next):
    identifier = str(uuid4())
    context = correlation_id.set(identifier)
    is_api = request.url.path.startswith("/api/")
    try:
        try:
            if is_api and request.url.scheme != "https":
                response = error_response(errors.HTTPS_REQUIRED)
            elif is_api and request.method not in SAFE_METHODS and (
                request.headers.getlist("origin") != [frontend_origin()]
                or request.headers.getlist("x-ascensores-request") != ["1"]
            ):
                response = error_response(errors.REQUEST_ORIGIN_DENIED)
            else:
                response = await call_next(request)
        except Exception as error:
            logger.error("Unhandled request error (%s); correlation_id=%s", type(error).__name__, identifier)
            response = error_response(errors.INTERNAL_ERROR)
        response.headers["X-Correlation-ID"] = identifier
        if is_api:
            response.headers["Cache-Control"] = "no-store"
        return response
    finally:
        correlation_id.reset(context)


@app.exception_handler(RequestValidationError)
async def validation_error(request: Request, error: RequestValidationError):
    details = [ValidationDetail(
        field=".".join(str(part) for part in item["loc"] if part not in ("body", "query", "path", "header")),
        code=item["type"], message=validation_message(item["type"]),
    ) for item in error.errors()]
    return error_response(errors.VALIDATION_ERROR, details=details)


@app.exception_handler(StarletteHTTPException)
async def http_error(request: Request, error: StarletteHTTPException):
    if isinstance(error, AppError):
        return error_response(error.definition, message=error.detail, headers=error.headers)
    code = HTTPStatus(error.status_code).name
    message = error.detail if isinstance(error.detail, str) and error.status_code < 500 else errors.INTERNAL_ERROR.message
    return error_response(errors.ErrorCode(code, message, error.status_code), headers=error.headers)


@app.exception_handler(SQLAlchemyError)
async def database_error(request: Request, error: SQLAlchemyError):
    return error_response(errors.DATABASE_UNAVAILABLE)


@app.exception_handler(database.DatabaseTLSConfigurationError)
async def database_tls_error(request: Request, error: database.DatabaseTLSConfigurationError):
    logger.error("Configuración TLS de PostgreSQL inválida; correlation_id=%s", correlation_id.get())
    return error_response(errors.DATABASE_UNAVAILABLE)


@app.get("/health", response_model=StatusResponse)
def health():
    return StatusResponse(status="ok")


@app.get("/ready", response_model=StatusResponse)
def ready():
    persistence.check_tables(database.get_engine(), Base.metadata)
    return StatusResponse(status="ready")


