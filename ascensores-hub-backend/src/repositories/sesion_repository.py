from sqlalchemy import select

from src.models.identidad_acceso import Sesion
from .usuario_repository import lock_user


def add_session(db, session):
    db.add(session)
    db.flush()
    return session


def get_session(db, identifier):
    return db.get(Sesion, identifier)


def find_session(db, digest):
    found = db.scalar(select(Sesion).where(Sesion.huella_token_sesion == digest))
    if found is None:
        return None, None
    user = lock_user(db, found.id_usuario)
    session = db.scalar(select(Sesion).where(Sesion.id_sesion == found.id_sesion)
                        .with_for_update().execution_options(populate_existing=True))
    return session, user


def lock_user_sessions(db, user_ids):
    return list(db.scalars(select(Sesion).where(Sesion.id_usuario.in_(user_ids))
                           .order_by(Sesion.id_sesion).with_for_update()
                           .execution_options(populate_existing=True)))
