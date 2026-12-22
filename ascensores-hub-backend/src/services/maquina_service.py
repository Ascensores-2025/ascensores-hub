from datetime import datetime

from src.models.maquina import Maquina
from src.schemas.maquina import ActividadMaquina, DetalleMaquina
from src.repositories import cliente_repository, maquina_repository, persistence
from src.services import acceso_service
from src.services.mutations import mutation, required, apply
from src.errors import AppError
from src.core import error_codes as errors

HISTORY_VIEWS = {"Preventivo": "preventivos", "Correctivo": "correctivos", "Emergencia": "emergencias"}


class RegistroServicio(ActividadMaquina):
    fecha_servicio: datetime | None = None


def list_machines(db, user):
    ids = None
    if acceso_service.current_role(db, user) != 'superadmin':
        ids = [local.id_local for local in acceso_service.authorized_locations(db, user, 'maquinas')]
    return maquina_repository.list_machines(db, ids)


def get_machine(db, user, machine_id):
    machine = required(next((row for row in list_machines(db, user) if row.id == machine_id), None), 'Maquina')
    history = [RegistroServicio.model_validate(row) for row in maquina_repository.list_history(db, machine.unidad, machine.id_local)]
    if history and acceso_service.current_role(db, user) != "superadmin":
        available_types = {item.tipo for item in history}
        granted_types = {kind for kind, view in HISTORY_VIEWS.items() if kind in available_types and any(
            local.id_local == machine.id_local for local in acceso_service.authorized_locations(db, user, view)
        )}
        history = [item for item in history if item.tipo in granted_types]
    latest = next((row for row in history if row.fecha_servicio and
                   row.fecha_servicio <= datetime.now(row.fecha_servicio.tzinfo)), None)
    return DetalleMaquina(
        **DetalleMaquina.model_validate(machine).model_dump(exclude={'historial', 'tecnico', 'supervisor', 'ultimo_mantenimiento'}),
        historial=history,
        tecnico=latest.tecnico if latest else None,
        supervisor=latest.supervisor if latest else None,
        ultimo_mantenimiento=latest.fecha_servicio if latest else None,
    )


def validate_local(db, identifier):
    local = required(cliente_repository.lock_local(db, identifier), 'Local')
    if local.eliminado:
        raise AppError(errors.ACCESS_INACTIVE_RECORDS)


@mutation('maquina', 'id')
def update_machine(db, user, payload):
    validate_local(db, payload.id_local)
    row = required(persistence.locked(db, Maquina, payload.id), 'Maquina')
    if row.eliminado:
        return required(None, 'Maquina')
    return apply(row, payload)

