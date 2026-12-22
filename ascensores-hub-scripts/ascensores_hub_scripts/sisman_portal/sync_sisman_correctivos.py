"""Sincroniza los certificados correctivos de las máquinas activas de BCP-POG."""

from .cli import run_job
from .correctivos import CORRECTIVOS_JOB


def main() -> int:
    """Ejecuta la sincronización de certificados correctivos."""
    return run_job(CORRECTIVOS_JOB, __doc__, "correctivos insertados o actualizados")


if __name__ == "__main__":
    raise SystemExit(main())
