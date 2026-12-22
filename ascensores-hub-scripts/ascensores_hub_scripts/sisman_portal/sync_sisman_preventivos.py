"""Sincroniza los certificados preventivos de las máquinas activas de BCP-POG."""

from .cli import run_job
from .preventivos import PREVENTIVOS_JOB


def main() -> int:
    """Ejecuta la sincronización de certificados preventivos."""
    return run_job(PREVENTIVOS_JOB, __doc__, "preventivos insertados o actualizados")


if __name__ == "__main__":
    raise SystemExit(main())
