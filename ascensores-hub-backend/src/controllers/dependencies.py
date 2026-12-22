from typing import Annotated

from fastapi import Depends
from fastapi.security import APIKeyCookie
from sqlalchemy.orm import Session

from src.config.database import get_connection
from src.core.session_cookie import COOKIE_NAME
from src.models.usuario_portal import UsuarioAutenticado
from src.services.sesion_service import authenticate

Database = Annotated[Session, Depends(get_connection)]
session_cookie = APIKeyCookie(name=COOKIE_NAME, auto_error=False)
SessionIdentifier = Annotated[str | None, Depends(session_cookie)]


def get_user(connection: Database, identifier: SessionIdentifier):
    return authenticate(connection, identifier or "")


CurrentUser = Annotated[UsuarioAutenticado, Depends(get_user)]
