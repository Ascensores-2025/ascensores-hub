from sqlalchemy import func, select, tuple_

from src.models.activity import ACTIVITY_COLUMNS, ACTIVITY_TABLES
from src.models.clientes import Local


def list_activity(db, activity, locations, *, admin=False):
    table = ACTIVITY_TABLES[activity]
    statement = select(*(table.c[name] for name in ACTIVITY_COLUMNS[activity]))
    if not admin:
        # Legacy activity stores a local name instead of id_local. Repeated names
        # within one client cannot be mapped safely, so exclude those names.
        duplicate_names = set(db.execute(
            select(Local.id_cliente, Local.nombre)
            .group_by(Local.id_cliente, Local.nombre)
            .having(func.count() > 1)
        ).all())
        pairs = [
            (str(local.id_cliente), local.nombre)
            for local in locations
            if (local.id_cliente, local.nombre) not in duplicate_names
        ]
        if not pairs:
            return []
        statement = statement.where(tuple_(table.c.id_cliente, table.c.locacion).in_(pairs))
    order = table.c.id
    if "fecha" in table.c:
        statement = statement.order_by(table.c.fecha.desc(), table.c.id)
    else:
        statement = statement.order_by(order)
    return [dict(row) for row in db.execute(statement).mappings().all()]
