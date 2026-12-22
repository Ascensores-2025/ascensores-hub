from sqlalchemy import text

from .source import DEFAULT_YEAR, fetch_procedure_rows, validate_identities
from .sync import SyncJob


SOURCE_PROCEDURE = "ASC_SMAN_P_GET_NEGOCIACION"
SOLICITUD_FIELDS = (
    "id_solicitud", "codigo_negocio_bas", "numero_solicitud", "unidad",
    "estado_solicitud", "moneda", "precio_venta_final", "precio_venta_final_dolar",
    "valor_venta", "valor_venta_dolar", "anio_solicitud", "primera_fecha_autorizacion",
    "fecha_solicitud", "fecha_autorizacion", "fecha_aceptacion", "email_cobran", "descripcion",
)
TARGET_FIELDS = (*SOLICITUD_FIELDS, "cantidad_certificados", "estado_certificados")


def extract_negociaciones(pyodbc, source_connection, contract, anio=DEFAULT_YEAR):
    """Lee las solicitudes desde el año indicado y su cantidad de certificados."""
    return fetch_procedure_rows(
        pyodbc, source_connection, SOURCE_PROCEDURE, contract,
        {field: field for field in TARGET_FIELDS}, anio=anio,
    )


def apply_negociaciones(connection, rows):
    """Valida la identidad del lote y guarda solo las negociaciones nuevas o distintas."""
    if not rows:
        return 0

    validate_identities(rows, "id_solicitud")
    columns = ", ".join(TARGET_FIELDS)
    values = ", ".join(f":{field}" for field in TARGET_FIELDS)

    mutable_fields = TARGET_FIELDS[1:]
    assignments = ", ".join(f"{field} = excluded.{field}" for field in mutable_fields)
    current = ", ".join(f"n.{field}" for field in mutable_fields)
    received = ", ".join(f"excluded.{field}" for field in mutable_fields)
    result = connection.execute(text(f"""
        INSERT INTO negociacion AS n ({columns}) VALUES ({values})
        ON CONFLICT (id_solicitud) DO UPDATE SET {assignments}
        WHERE ROW({current}) IS DISTINCT FROM ROW({received})
    """), sorted(rows, key=lambda row: row["id_solicitud"]))
    return result.rowcount


NEGOCIACIONES_JOB = SyncJob(
    SOURCE_PROCEDURE, "NEGOCIACION", 874246, extract_negociaciones, apply_negociaciones,
)
