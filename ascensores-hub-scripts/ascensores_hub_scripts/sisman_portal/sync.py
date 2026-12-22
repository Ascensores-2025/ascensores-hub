from collections.abc import Callable
from dataclasses import dataclass
from datetime import datetime, timezone

from sqlalchemy.exc import SQLAlchemyError

from . import audit, source
from .config import connection_settings
from .source import SyncDataError
from .statuses import apply_statuses


CONTRACT = "BCP-POG"


@dataclass(frozen=True)
class SyncJob:
    """Define el origen, el destino y las funciones que ejecuta una sincronización."""

    source_procedure: str
    target_table: str
    lock_key: int
    extract: Callable
    apply: Callable


MACHINE_STATUS_JOB = SyncJob(
    source.MACHINE_PROCEDURE, "MAQUINA",
    874242, source.extract_statuses, apply_statuses,
)


@dataclass(frozen=True)
class SyncResult:
    """Identifica la ejecución y resume qué se leyó, qué cambió y qué falló."""

    run_id: int
    extracted: int | None
    updated: int = 0
    error_stage: str | None = None
    error_detail: str | None = None


def failure_details(error, pyodbc):
    """Traduce el error a un mensaje de auditoría sin exponer datos de conexión."""
    if isinstance(error, SyncDataError):
        return None, str(error)
    if isinstance(error, pyodbc.Error):
        code = str(error.args[0]) if error.args else ""
        code = code if len(code) == 5 and code.isalnum() else None
        message = str(error)
        if "-2146893019" in message:
            return code, "El certificado de SQL Server proviene de una CA no confiable en este equipo."
        if "-2146893022" in message:
            return code, "El nombre del certificado de SQL Server no coincide con el servidor configurado."
        if "(229)" in message:
            return code, "SQL Server denegó un permiso durante la extracción (229). Revisa el permiso EXECUTE del procedimiento SISMAN."
        if "(2812)" in message:
            return code, "SQL Server no encontró el procedimiento SISMAN en la base configurada (2812)."
        explanations = {
            "08001": "El driver ODBC no pudo establecer la conexión con SQL Server.",
            "28000": "SQL Server rechazó la autenticación.",
            "HYT00": "Se agotó el tiempo de espera de SQL Server.",
            "HYT01": "Se agotó el tiempo de espera al conectar a SQL Server.",
        }
        diagnostic = f" (SQLSTATE {code})" if code else ""
        return code, explanations.get(code, f"El driver ODBC informó un error durante la extracción{diagnostic}.")
    if isinstance(error, SQLAlchemyError):
        code = getattr(getattr(error, "orig", None), "sqlstate", None)
        if code == "23505":
            return code, "Se encontró una clave duplicada al registrar las filas de sincronización."
        if code == "23503":
            return code, "Falta una referencia requerida en el destino, como un contrato o un código de catálogo."
        if code == "23502":
            return code, "Falta un valor obligatorio para guardar el registro."
        return code, "PostgreSQL rechazó la operación de sincronización."


def synchronize(engine, pyodbc, job: SyncJob = MACHINE_STATUS_JOB, *, anio=source.DEFAULT_YEAR) -> SyncResult:
    """Aplica un trabajo en su propia transacción y conserva su resultado en auditoría."""
    source_connection, source_database = connection_settings()
    source_procedure = f"{source_database}.{job.source_procedure}"
    with engine.begin() as connection:
        run_id = audit.start_run(connection, source_procedure, CONTRACT, job.target_table)

    extracted_at = None
    row_count = None
    stage = "lock"
    try:
        with engine.begin() as connection:
            audit.lock_sync(connection, job.lock_key)
            stage = "extraction"
            rows = job.extract(pyodbc, source_connection, CONTRACT, anio)
            extracted_at = datetime.now(timezone.utc)
            row_count = len(rows)
            stage = "update"
            updated = job.apply(connection, rows)
            audit.finish_run(connection, run_id, "completed", extracted_at, row_count)
    except (pyodbc.Error, SQLAlchemyError, SyncDataError) as error:
        code, detail = failure_details(error, pyodbc)
        with engine.begin() as connection:
            audit.finish_run(connection, run_id, "failed", extracted_at, row_count, stage, code, detail)
        return SyncResult(run_id, row_count, error_stage=stage, error_detail=detail)

    return SyncResult(run_id, row_count, updated)
