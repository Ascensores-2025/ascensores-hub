from fastapi import APIRouter, Response
from src.core.session_cookie import issue_session_cookie
from src.schemas.identidad_acceso.autenticacion import Credenciales
from src.schemas.identidad_acceso.sesion import Sesion
from src.services import autenticacion_service
from .dependencies import Database

router = APIRouter(prefix="/auth", tags=["authentication"])


@router.post("/login", response_model=Sesion)
def login(payload: Credenciales, response: Response, connection: Database):
    issued = autenticacion_service.login(connection, payload)
    issue_session_cookie(response, issued.identifier, issued.max_age)
    return issued.profile
