from typing import Literal

from pydantic import BaseModel, Field


class ValidationDetail(BaseModel):
    field: str
    code: str
    message: str


class ErrorResponse(BaseModel):
    error_message: str
    error_code: str
    status_code: int
    error: str
    details: list[ValidationDetail] = Field(default_factory=list)


class StatusResponse(BaseModel):
    status: Literal["ok", "ready"]


class AccessResponse(BaseModel):
    permitido: bool
