from http import HTTPStatus

from fastapi import HTTPException
from fastapi.responses import JSONResponse

from src.core.error_codes import ErrorCode
from src.schemas.responses import ErrorResponse


class AppError(HTTPException):
    def __init__(self, error: ErrorCode, headers=None, **message_params):
        super().__init__(error.status_code, error.message.format(**message_params), headers)
        self.definition = error
        self.error_code = error.code


def error_response(error: ErrorCode, *, details=(), headers=None, message=None):
    body = ErrorResponse(
        status_code=error.status_code, error_code=error.code,
        error_message=error.message if message is None else message,
        error=HTTPStatus(error.status_code).phrase, details=list(details),
    )
    return JSONResponse(status_code=error.status_code, content=body.model_dump(mode="json"), headers=headers)
