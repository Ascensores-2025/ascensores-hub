from sqlalchemy import select, func, case, or_

from src.models.clientes import Cliente, Local
from .persistence import locked


def list_clients(db):
    return list(db.scalars(_client_query()))


def _client_query(search="", active_only=True):
    active = func.lower(func.trim(Cliente.estado)) == "activo"
    query = select(Cliente).where(Cliente.eliminado.is_(False))
    if active_only:
        query = query.where(active)
    if search.strip():
        # contains autoescapes SQL wildcard characters and binds user input.
        term = search.strip().lower()
        query = query.where(or_(
            func.lower(Cliente.razon_social).contains(term, autoescape=True),
            func.lower(Cliente.numero_documento).contains(term, autoescape=True),
        ))
    return query.order_by(case((active, 0), else_=1), Cliente.fecha_creacion.desc(), Cliente.id.desc())


def page_clients(db, limit, offset, search="", active_only=True):
    query = _client_query(search, active_only)
    total = db.scalar(select(func.count()).select_from(query.order_by(None).subquery()))
    return {"items": list(db.scalars(query.limit(limit).offset(offset))),
            "total": total, "limit": limit, "offset": offset}


def get_client(db, identifier):
    return db.get(Cliente, identifier)


def lock_client(db, identifier):
    return locked(db, Cliente, identifier)


def lock_client_by_code(db, code):
    return db.scalar(select(Cliente).where(Cliente.id_cliente == code).with_for_update())


def get_client_by_code(db, code):
    return db.scalar(select(Cliente).where(Cliente.id_cliente == code))


def lock_local(db, identifier):
    return locked(db, Local, identifier)


def list_locals(db, client_id=None):
    query = select(Local).order_by(Local.nombre, Local.id_local)
    if client_id is not None:
        query = query.where(Local.id_cliente == client_id)
    return list(db.scalars(query))
