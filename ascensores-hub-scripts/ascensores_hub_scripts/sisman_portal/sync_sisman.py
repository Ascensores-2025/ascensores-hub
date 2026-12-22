"""Sincroniza máquinas, negociaciones, correctivos, preventivos y emergencias de SISMAN."""

from .cli import run_jobs
from .correctivos import CORRECTIVOS_JOB
from .emergencias import EMERGENCIAS_JOB
from .negociaciones import NEGOCIACIONES_JOB
from .preventivos import PREVENTIVOS_JOB
from .sync import MACHINE_STATUS_JOB


JOBS = (
    (MACHINE_STATUS_JOB, "máquinas actualizadas"),
    (NEGOCIACIONES_JOB, "negociaciones insertadas o actualizadas"),
    (CORRECTIVOS_JOB, "correctivos insertados o actualizados"),
    (PREVENTIVOS_JOB, "preventivos insertados o actualizados"),
    (EMERGENCIAS_JOB, "emergencias insertadas o actualizadas"),
)


def main() -> int:
    """Ejecuta todas las sincronizaciones con una sola configuración."""
    return run_jobs(JOBS, __doc__)


if __name__ == "__main__":
    raise SystemExit(main())
