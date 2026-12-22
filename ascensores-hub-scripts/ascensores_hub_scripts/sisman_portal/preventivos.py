from sqlalchemy import text

from .mantenimientos import MaintenanceSync
from .sync import SyncDataError


def resolve_maintenance_type(connection, values):
    """Asigna al certificado el nombre del catálogo activo."""
    maintenance_type = connection.execute(text("""
        SELECT tipo_mantenimiento FROM tipo_mantenimiento
        WHERE NOT eliminado
          AND lower(btrim(tipo_mantenimiento)) = lower(btrim(:tipo_mantenimiento_origen))
    """), values).scalar_one_or_none()
    if maintenance_type is None:
        raise SyncDataError(
            f"El certificado preventivo {values['id_origen']} no tiene un tipo de mantenimiento en el catálogo activo."
        )
    values["tipo_mantenimiento"] = maintenance_type


PREVENTIVOS_JOB = MaintenanceSync(
    source_procedure="ASC_SMAN_P_GET_PREVENTIVO",
    source_id="id_certificado_mes",
    record_type="PREVENTIVO",
    detail_fields={
        "tipo_mantenimiento": "tipo_mantenimiento",
        "tipo_mantenimiento_origen": "tipo_mantenimiento",
        "fecha_emision": "fecha_emision",
        "fecha_llegada_mant": "fecha_llegada_mant",
        "fecha_salida_mant": "fecha_salida_mant",
        "fecha_prog_inicio": "fecha_prog_inicio",
        "fecha_prog_fin": "fecha_prog_fin",
        "observacion": "observacion",
    },
    prepare_detail=resolve_maintenance_type,
).job(874244)
