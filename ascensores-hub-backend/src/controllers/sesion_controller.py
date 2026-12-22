from fastapi import APIRouter, Response
from src.core import error_codes as errors
from src.core.session_cookie import clear_session_cookie
from src.errors import AppError
from src.schemas.identidad_acceso.sesion import Sesion
from src.services import sesion_service
from .dependencies import CurrentUser, Database, SessionIdentifier, get_user

router = APIRouter(prefix="/auth", tags=["sesion"])


@router.get("/session", response_model=Sesion)
def get_session(connection: Database, user: CurrentUser):
    return sesion_service.session_payload(connection, user)


@router.delete("/session", status_code=204)
def logout(connection: Database, identifier: SessionIdentifier, response: Response):
    try:
        user = get_user(connection, identifier)
    except AppError as error:
        if error.definition != errors.SESSION_INVALID:
            raise
    else:
        sesion_service.logout(connection, user)
    clear_session_cookie(response)


@router.post("/interaction", status_code=204)
def interaction(connection: Database, user: CurrentUser):
    sesion_service.interaction(connection, user)
