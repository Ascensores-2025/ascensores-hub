from src.errors import AppError
from src.core import error_codes as errors
from src.models.clientes import Cliente, Local
from src.schemas.clientes.cliente import GuardarCliente
from src.repositories import cliente_repository, usuario_repository, persistence
from .mutations import mutation, required, apply
from .sesion_service import revoke_sessions
from .acceso_service import require_admin, authorized_locations, visible_clients


def list_clients(db, user):
    if user.codigo_rol == "superadmin":
        require_admin(db, user)
        return cliente_repository.list_clients(db)
    return visible_clients(db, user)


@mutation("cliente", "id")
def save_client(db, user, payload):
    # Lock account rows before the client, as assignment and grant writes do.
    usuario_repository.lock_client_users(db, payload.id)
    row = cliente_repository.lock_client(db, payload.id)
    if row is None:
        row = Cliente()
        persistence.add(db, row)
    if payload.eliminado or (payload.estado or "").strip().lower() == "inactivo":
        # Re-read assignments after the client lock to include grants committed while waiting.
        revoke_sessions(db, usuario_repository.client_user_ids(db, payload.id), "cliente_desactivado", user.id_usuario)
    return apply(row, payload)


def update_client_status(db, user, client_id, state):
    require_admin(db, user)
    row = get_client(db, user, client_id)
    return save_client(db, user, GuardarCliente.model_validate(row, from_attributes=True).model_copy(update={"estado": state.strip().upper()}))


def page_clients(db, user, limit, offset, search="", active_only=False):
    require_admin(db, user)
    return cliente_repository.page_clients(db, limit, offset, search, active_only)


def get_client(db, user, client_id):
    require_admin(db, user)
    row = cliente_repository.get_client(db, client_id)
    return required(row if row is not None and not row.eliminado else None, "Cliente")


def list_locals(db, user, view="resumen", client_id=None):
    if user.codigo_rol == "superadmin":
        require_admin(db, user)
        return cliente_repository.list_locals(db, client_id)
    if client_id is None:
        return authorized_locations(db, user, view)
    client = cliente_repository.get_client_by_code(db, client_id)
    return authorized_locations(db, user, view, client.id) if client else []


@mutation("local", "id_local")
def save_local(db, user, payload):
    client = required(cliente_repository.lock_client_by_code(db, payload.id_cliente), "Cliente")
    row = required(cliente_repository.lock_local(db, payload.id_local), "Local")
    validate_local(payload, row, client)
    return apply(row, payload)


def validate_local(payload, row, client):
    if row and row.id_cliente != payload.id_cliente:
        raise AppError(errors.LOCAL_CLIENT_IMMUTABLE)
    if not payload.eliminado and client.eliminado:
        raise AppError(errors.CLIENT_INACTIVE)


@mutation("local", "id_local")
def create_local(db, user, payload):
    client = required(cliente_repository.lock_client_by_code(db, payload.id_cliente), "Cliente")
    validate_local(payload, None, client)
    return apply(persistence.add(db, Local()), payload)
