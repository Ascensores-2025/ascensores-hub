"""Sincroniza las llamadas de emergencia de las máquinas activas de BCP-POG."""

from .cli import run_job
from .emergencias import EMERGENCIAS_JOB


def main() -> int:
    """Ejecuta la sincronización de llamadas de emergencia."""
    return run_job(EMERGENCIAS_JOB, __doc__, "emergencias insertadas o actualizadas")


if __name__ == "__main__":
    raise SystemExit(main())
