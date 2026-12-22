"""Sincroniza los datos técnicos y el estado de las máquinas activas de BCP-POG."""

from .cli import run_job
from .sync import MACHINE_STATUS_JOB


def main() -> int:
    """Ejecuta la sincronización de datos técnicos y estados de máquinas."""
    return run_job(MACHINE_STATUS_JOB, __doc__, "máquinas actualizadas")


if __name__ == "__main__":
    raise SystemExit(main())
