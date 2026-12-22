"""Sincroniza las solicitudes de SISMAN en la tabla de negociaciones."""

from .cli import run_job
from .negociaciones import NEGOCIACIONES_JOB


def main() -> int:
    """Ejecuta únicamente la sincronización de negociaciones."""
    return run_job(NEGOCIACIONES_JOB, __doc__, "negociaciones insertadas o actualizadas")


if __name__ == "__main__":
    raise SystemExit(main())
