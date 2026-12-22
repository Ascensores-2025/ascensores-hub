from sqlalchemy import select, text

from src.models.clientes import Local
from src.models.maquina import Maquina
from src.repositories.maquina_repository import known_unit_location


def activity_rows(db, projection, key, fields, local_ids, ids):
    identifier = projection.c[key]
    text_ids = key == "id"
    lookup_ids = [str(value) for value in ids] if text_ids else ids
    unit = projection.c.codigo_maquina if text_ids else projection.c.unidad
    query = select(identifier.label("record_id"), projection.c.id_local, *(projection.c[field] for field in fields))
    rows = db.execute(query.where(projection.c.id_local.in_(local_ids), identifier.in_(lookup_ids),
                                  known_unit_location(unit, projection.c.id_local))).mappings()
    by_id = {int(row["record_id"]): dict(row, record_id=int(row["record_id"])) for row in rows}
    return [by_id[value] for value in ids if value in by_id]


def inventory_rows(db, local_ids, ids):
    statement = (select(Maquina.id.label("record_id"), Maquina.id_local, Maquina.unidad, Maquina.alias,
                        Local.nombre, Maquina.marca, Maquina.modelo, Maquina.estado_maquina)
                 .join(Local, Local.id_local == Maquina.id_local)
                 .where(Maquina.id_local.in_(local_ids), Maquina.id.in_(ids), Maquina.eliminado.is_(False)))
    rows = {row["record_id"]: row for row in db.execute(statement).mappings()}
    return [rows[value] for value in ids if value in rows]


def certificate_row_by_task(db, projection, key, task_field, local_ids, task_number):
    columns = projection.c
    identifier = columns[key]
    task = columns[task_field]
    text_ids = key == "id"
    unit = columns.codigo_maquina if text_ids else columns.unidad
    query = select(identifier.label("record_id"), columns.id_local, task).where(
        task == (str(task_number) if text_ids else task_number),
        columns.id_local.in_(local_ids),
        known_unit_location(unit, columns.id_local),
    ).limit(1)
    return db.execute(query).mappings().first()


def tarea_compartida(db, record_id, numero_tarea):
    return db.scalar(text("""
        SELECT EXISTS (
            SELECT 1 FROM mantenimiento AS actual
            JOIN mantenimiento AS otro ON otro.nro_tarea_of = :numero_tarea
            WHERE actual.id_mantenimiento = :record_id
              AND (otro.unidad, otro.id_contrato) IS DISTINCT FROM (actual.unidad, actual.id_contrato)
        )
    """), {"record_id": record_id, "numero_tarea": numero_tarea})
