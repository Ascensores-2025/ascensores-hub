from src.repositories import contrato_repository
from src.services import acceso_service
from src.services.mutations import mutation, required, apply
from src.repositories import cliente_repository, persistence
from src.models.contrato import Contrato
from src.errors import AppError
from src.core import error_codes as errors


def list_contracts(db, user):
    if acceso_service.current_role(db, user) == 'superadmin':
        return contrato_repository.list_contracts(db)
    locations = acceso_service.authorized_locations(db, user, "maquinas")
    return contrato_repository.list_contracts(db, [local.id_local for local in locations])


def get_contract(db, user, contract_id, unit):
    return required(next((r for r in list_contracts(db, user)
                          if (r.id_contrato, r.unidad) == (contract_id, unit)), None), 'Contrato')


@mutation('contrato', 'id_contrato')
def update_contract(db, user, payload):
    if acceso_service.current_role(db, user) != 'superadmin':
        raise AppError(errors.ADMIN_REQUIRED)
    row = required(contrato_repository.get_contract(db, payload.id_contrato, payload.unidad), 'Contrato')
    client = required(cliente_repository.lock_client_by_code(db, payload.id_cliente), 'Cliente')
    if client.eliminado:
        raise AppError(errors.CLIENT_INACTIVE)
    return apply(row, payload)
