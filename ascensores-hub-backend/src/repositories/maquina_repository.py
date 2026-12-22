from sqlalchemy import literal_column, select, text
from sqlalchemy.orm import aliased
from src.models.maquina import Maquina
from src.schemas.maquina import Maquina as MaquinaRead


PENDING_CALL = """(
    lower(trim(COALESCE(estado.estado, ''))) = 'pendiente'
    OR (NULLIF(trim(estado.estado), '') IS NULL
        AND e.fecha_solucion IS NULL AND e.fecha_salida IS NULL AND e.fecha_llegada IS NULL)
)"""

HISTORY_SOURCE = """
    FROM mantenimiento m
    LEFT JOIN mantenimiento_preventivo mp ON mp.id_mantenimiento = m.id_mantenimiento
    LEFT JOIN mantenimiento_correctivo mc ON mc.id_mantenimiento = m.id_mantenimiento
    LEFT JOIN emergencia e ON e.id_mantenimiento = m.id_mantenimiento
    LEFT JOIN estado_mantenimiento estado
        ON estado.id_estado_mantenimiento = COALESCE(e.id_estado_llamada, m.id_estado_mantenimiento)
        AND estado.eliminado = false
        AND ((m.tipo_registro = 'PREVENTIVO' AND estado.es_preventivo = true)
            OR (m.tipo_registro = 'CORRECTIVO' AND estado.es_correctivo = true)
            OR (m.tipo_registro = 'EMERGENCIA' AND estado.es_llamada = true))
"""

SERVICE_DATE = f"""
    CASE
        WHEN lower(trim(COALESCE(estado.estado, ''))) IN
            ('pendiente', 'programado', 'anulado', 'rechazado', 'cancelado') THEN NULL
        WHEN m.tipo_registro = 'EMERGENCIA' AND {PENDING_CALL} THEN NULL
        WHEN m.tipo_registro = 'EMERGENCIA' THEN COALESCE(e.fecha_solucion, e.fecha_salida, e.fecha_llegada)
        WHEN m.tipo_registro = 'PREVENTIVO' THEN COALESCE(mp.fecha_salida_mant, mp.fecha_llegada_mant,
            CASE WHEN lower(trim(estado.estado)) IN ('completo', 'completado', 'finalizado') THEN m.fecha_creacion END)
        WHEN m.tipo_registro = 'CORRECTIVO' THEN COALESCE(mc.fecha_salida_correc, mc.fecha_llegada_correc,
            CASE WHEN lower(trim(estado.estado)) IN ('completo', 'completado', 'finalizado') THEN m.fecha_creacion END)
    END
"""


def effective_status(machine):
    return f"""
        CASE WHEN NOT EXISTS (SELECT 1 FROM maquina other
                              WHERE other.unidad = {machine}.unidad AND other.id_local <> {machine}.id_local)
              AND (
                SELECT m.tipo_registro = 'EMERGENCIA' AND {PENDING_CALL}
                {HISTORY_SOURCE}
                WHERE m.unidad = {machine}.unidad
                  AND (e.fecha_llamada <= CURRENT_TIMESTAMP OR ({SERVICE_DATE}) <= CURRENT_TIMESTAMP)
                ORDER BY COALESCE(
                    CASE WHEN ({SERVICE_DATE}) <= CURRENT_TIMESTAMP THEN ({SERVICE_DATE}) END,
                    e.fecha_llamada
                ) DESC, m.id_mantenimiento DESC
                LIMIT 1
              )
            THEN 'Parado' ELSE {machine}.estado_maquina END
    """


def known_unit_location(unit, local_id):
    other = aliased(Maquina)
    conflict = select(other.id).where(other.unidad == unit, other.id_local != local_id).correlate_except(other)
    return ~conflict.exists()


def list_machines(db, local_ids=None):
    query = select(Maquina, literal_column(effective_status("maquina"))).where(Maquina.eliminado.is_(False)).order_by(Maquina.id)
    if local_ids is not None:
        query = query.where(Maquina.id_local.in_(local_ids))
    return [MaquinaRead.model_validate(row).model_copy(update={"estado_maquina": status})
            for row, status in db.execute(query)]


def list_history(db, unidad, local_id):
    return db.execute(text(f"""
        SELECT m.id_mantenimiento, m.numero_registro, m.nro_tarea_of,
            CASE m.tipo_registro
                WHEN 'PREVENTIVO' THEN 'Preventivo'
                WHEN 'CORRECTIVO' THEN 'Correctivo'
                WHEN 'EMERGENCIA' THEN 'Emergencia'
            END AS tipo,
            COALESCE(({SERVICE_DATE}), e.fecha_llamada, m.fecha_actualizacion, m.fecha_creacion) AS fecha,
            ({SERVICE_DATE}) AS fecha_servicio,
            CASE m.tipo_registro
                WHEN 'PREVENTIVO' THEN COALESCE(NULLIF(mp.observacion, ''), mp.tipo_mantenimiento, 'Mantenimiento preventivo')
                WHEN 'CORRECTIVO' THEN COALESCE(NULLIF(mc.trabajo, ''), mc.observacion, 'Mantenimiento correctivo')
                WHEN 'EMERGENCIA' THEN COALESCE(NULLIF(e.observacion_tecnico, ''), e.descripcion_reclamo, 'Emergencia')
            END AS detalle,
            estado.estado, m.mecanico AS tecnico, m.supervisor
        {HISTORY_SOURCE}
        WHERE m.unidad = :unidad
          AND NOT EXISTS (SELECT 1 FROM maquina other
                          WHERE other.unidad = m.unidad AND other.id_local <> :local_id)
        ORDER BY fecha DESC, m.id_mantenimiento DESC
    """), {'unidad': unidad, 'local_id': local_id}).mappings().all()
