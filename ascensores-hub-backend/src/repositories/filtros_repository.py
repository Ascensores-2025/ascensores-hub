from datetime import datetime, time, timedelta
from zoneinfo import ZoneInfo

from sqlalchemy import func, text

from src.schemas.filtros import CatalogosFiltros
from src.repositories.maquina_repository import HISTORY_SOURCE, SERVICE_DATE, effective_status, known_unit_location


def load_catalogs(db, view, local_ids):
    if view == "maquina":
        return _machine_catalog(db, local_ids)
    data = db.scalar(text('SELECT filtros_catalogos(:view, CAST(:local_ids AS integer[]))'),
                     {'view': view, 'local_ids': local_ids})
    return CatalogosFiltros.model_validate(data)


def _machine_catalog(db, local_ids):
    data = db.scalar(text(f"""
        WITH equipamiento AS (
            SELECT ma.*, ({effective_status("ma")}) AS estado_efectivo,
                (SELECT MAX(servicio.fecha) FROM (
                    SELECT ({SERVICE_DATE}) AS fecha
                    {HISTORY_SOURCE}
                    WHERE m.unidad = ma.unidad AND NOT EXISTS (
                        SELECT 1 FROM maquina other
                        WHERE other.unidad = ma.unidad AND other.id_local <> ma.id_local
                    )
                ) servicio WHERE servicio.fecha <= CURRENT_TIMESTAMP) AS ultimo_mantenimiento
            FROM maquina ma
            WHERE NOT ma.eliminado AND ma.id_local = ANY(CAST(:local_ids AS integer[]))
        )
        SELECT jsonb_build_object(
            'maquinas', COALESCE(jsonb_agg(
                (to_jsonb(eq) - 'eliminado' - 'estado_efectivo') || jsonb_build_object(
                    'id', eq.id::text, 'codigo', eq.unidad, 'nombre', COALESCE(eq.alias, eq.unidad),
                    'estado_maquina', eq.estado_efectivo
                ) ORDER BY eq.id), '[]'::jsonb),
            'estados', COALESCE(jsonb_agg(DISTINCT eq.estado_efectivo ORDER BY eq.estado_efectivo)
                FILTER (WHERE NULLIF(trim(eq.estado_efectivo), '') IS NOT NULL), '[]'::jsonb),
            'anios', '[]'::jsonb
        )
        FROM equipamiento eq
    """), {"local_ids": local_ids})
    return CatalogosFiltros.model_validate(data)


def activity_conditions(view, local_ids, *, cliente_ids=None, local_filter_ids=None,
                        maquina_ids=None, periodos=None, estados=None, unidad=None,
                        tecnico=None, supervisor=None, fecha_desde=None, fecha_hasta=None):
    conditions = [view.c.id_local.in_(local_ids), known_unit_location(view.c.unidad, view.c.id_local)]
    for column, values in ((view.c.cliente_id, cliente_ids), (view.c.id_local, local_filter_ids),
                           (view.c.maquina_pk, maquina_ids), (view.c.estado, estados)):
        if values:
            conditions.append(column.in_(values))
    if periodos:
        month = func.to_char(view.c.fecha_periodo.op("AT TIME ZONE")("America/Lima"), "YYYY-MM")
        conditions.append(month.in_(periodos))
    for column, value in ((view.c.unidad, unidad), (view.c.tecnico, tecnico), (view.c.supervisor, supervisor)):
        if value:
            conditions.append(column.ilike(f"%{value}%"))
    lima = ZoneInfo("America/Lima")
    if fecha_desde:
        conditions.append(view.c.fecha_periodo >= datetime.combine(fecha_desde, time.min, lima))
    if fecha_hasta:
        conditions.append(view.c.fecha_periodo < datetime.combine(fecha_hasta + timedelta(days=1), time.min, lima))
    return conditions
