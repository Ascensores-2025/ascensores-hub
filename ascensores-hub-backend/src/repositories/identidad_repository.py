"""Identity lookup for credential verification; no session persistence."""
from sqlalchemy import func, select

from src.models.identidad_acceso import Usuario


def find_credentials(db, username):
    return db.scalar(select(Usuario).where(
        func.lower(Usuario.nombre_usuario) == username.strip().lower()).with_for_update())
