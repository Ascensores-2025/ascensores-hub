from fastapi import APIRouter
from .dependencies import CurrentUser, Database
from .validation import matching
from src.schemas.identidad_acceso import usuario as schema
from src.services import usuario_service as service

router = APIRouter(tags=["usuario"])


@router.get("/users", response_model=list[schema.Usuario])
def list_users(connection: Database, user: CurrentUser):
    return service.list_users(connection, user)


@router.put("/users/{user_id}", response_model=schema.Usuario)
def save_user(user_id: str, payload: schema.GuardarUsuario, connection: Database, user: CurrentUser):
    matching(user_id, payload.id_usuario)
    return service.save_user(connection, user, payload)


@router.post("/users/client", response_model=schema.Usuario, status_code=201)
def create_user_with_client_access(payload: schema.CrearUsuarioCliente, connection: Database, user: CurrentUser):
    """Crea una cuenta nueva, su asignación al cliente y sus accesos en una transacción.

    Para asignar una cuenta existente, usa POST /user-clients.
    """
    return service.create_user_with_client_access(connection, user, payload)


@router.get("/clients/{client_id}/users", response_model=list[schema.UsuarioClienteResumen])
def list_client_users(client_id: int, connection: Database, user: CurrentUser):
    return service.list_client_users(connection, user, client_id)


@router.get("/clients/{client_id}/user-editor", response_model=schema.EditorUsuarioCliente)
def user_editor(client_id: int, connection: Database, user: CurrentUser, user_id: str | None = None):
    return service.user_editor(connection, user, client_id, user_id)


@router.put("/clients/{client_id}/users/{user_id}", response_model=schema.Usuario)
def update_client_user(client_id: int, user_id: str, payload: schema.ActualizarUsuarioCliente, connection: Database, user: CurrentUser):
    matching(client_id, payload.id_cliente)
    matching(user_id, payload.id_usuario)
    return service.update_client_user(connection, user, payload)
