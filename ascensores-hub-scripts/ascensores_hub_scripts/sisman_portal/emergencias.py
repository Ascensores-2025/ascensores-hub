from .mantenimientos import MaintenanceSync
from .source import DEFAULT_YEAR, fetch_procedure_rows


SOURCE_PROCEDURE = "ASC_SMAN_P_GET_LLAMADA"
PARENT_FIELDS = (
    "numero_registro", "unidad", "id_contrato", "supervisor", "mecanico",
    "subruta", "ruta", "nro_tarea_of", "fecha_creacion", "fecha_actualizacion",
)
ELEMENT_FIELDS = (
    "id_elemento_maquina", "id_elemento_maquina2", "id_elemento_maquina3", "id_elemento_maquina4",
)
DETAIL_FIELDS = (
    "id_estado_llamada", "fecha_llamada", "fecha_llegada", "fecha_salida", "fecha_solucion",
    "descripcion_reclamo", "id_falla", "id_falla2", "id_falla3", "id_falla4", "id_tipo_reclamo",
    "observacion_tecnico", "tipo_codificacion", "falla_relacionada", *ELEMENT_FIELDS, "tipo_falla",
    "tipo_reclamo_final", "fecha_actualizacion_origen",
)


def extract_emergencias(pyodbc, source_connection, contract, anio=DEFAULT_YEAR):
    """Lee las llamadas vigentes del contrato desde el año indicado."""
    fields = {field: field for field in (*PARENT_FIELDS, *DETAIL_FIELDS)}
    fields.update(
        id_origen="id_llamada",
        numero_registro="numero_llamada",
        fecha_creacion="date_create",
        fecha_actualizacion="date_log",
        fecha_actualizacion_origen="date_log",
    )
    rows = fetch_procedure_rows(
        pyodbc, source_connection, SOURCE_PROCEDURE, contract, fields, anio=anio,
    )
    for row in rows:
        for field in ELEMENT_FIELDS:
            if row[field] in (0, "0"):
                row[field] = None
        for field in ("tipo_falla", "tipo_reclamo_final"):
            value = row[field]
            if isinstance(value, str):
                row[field] = value.strip() or None
    return rows


EMERGENCIAS_JOB = MaintenanceSync(
    source_procedure=SOURCE_PROCEDURE,
    source_id="id_llamada",
    record_type="EMERGENCIA",
    detail_fields={field: field for field in DETAIL_FIELDS},
    table_name="emergencia",
    identity=("id_origen", "numero_registro"),
    parent_fields=PARENT_FIELDS,
).job(874245, extract=extract_emergencias)
