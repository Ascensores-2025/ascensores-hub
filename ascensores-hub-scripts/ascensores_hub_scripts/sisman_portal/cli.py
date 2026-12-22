import argparse
import sys
from pathlib import Path

import pyodbc
from dotenv import load_dotenv
from sqlalchemy.exc import SQLAlchemyError

from .database import create_database_engine, database_schema
from .source import DEFAULT_YEAR
from .sync import synchronize


def run_job(job, description, result_label) -> int:
    """Ejecuta el comando de una sola sincronización."""
    return run_jobs(((job, result_label),), description)


def run_jobs(jobs, description) -> int:
    """Carga la configuración y ejecuta los trabajos en el orden indicado."""
    parser = argparse.ArgumentParser(description=description)
    parser.add_argument(
        "--anio", type=int, default=DEFAULT_YEAR, metavar="AAAA",
        help=f"Año inicial del historial (por defecto {DEFAULT_YEAR}). Solo aplica a los trabajos con historial.",
    )
    args = parser.parse_args()
    if not 1 <= args.anio <= 9999:
        parser.error("--anio debe estar entre 1 y 9999.")
    load_dotenv(Path.cwd() / ".env")

    try:
        engine = create_database_engine(database_schema())
        try:
            failed = False
            for job, result_label in jobs:
                if not _execute_job(engine, job, result_label, args.anio):
                    failed = True
            return int(failed)
        finally:
            engine.dispose()
    except KeyError as error:
        print(f"Falta la variable de entorno {error.args[0]}.", file=sys.stderr)
        return 1
    except ValueError as error:
        print(str(error), file=sys.stderr)
        return 1


def _execute_job(engine, job, result_label, anio) -> bool:
    """Informa el resultado por destino y permite continuar si un trabajo falla."""
    target = job.target_table
    try:
        result = synchronize(engine, pyodbc, job, anio=anio)
    except ValueError as error:
        print(f"[{target}] {error}", file=sys.stderr)
        return False
    except SQLAlchemyError as error:
        print(f"[{target}] Error de PostgreSQL durante la ejecución ({type(error).__name__}).",
              file=sys.stderr)
        return False

    if result.error_stage:
        print(f"[{target}] Ejecución {result.run_id}: falló en {result.error_stage}. {result.error_detail}",
              file=sys.stderr)
        return False

    print(f"[{target}] Ejecución {result.run_id}: {result.extracted} filas extraídas, "
          f"{result.updated} {result_label}.")
    return True
