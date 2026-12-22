from fastapi import APIRouter, Query
from .dependencies import CurrentUser, Database
from .validation import matching
from src.schemas import identidad_acceso as schema
from src.services import acceso_service as service
from src.schemas.responses import AccessResponse

router = APIRouter(tags=["acceso"])


@router.get("/roles", response_model=list[schema.Rol])
def list_roles(connection: Database, user: CurrentUser):
    return service.list_roles(connection, user)


@router.get("/views", response_model=list[schema.Vista])
def list_views(connection: Database, user: CurrentUser):
    return service.list_views(connection, user)


@router.get("/user-clients", response_model=list[schema.UsuarioCliente])
def list_user_clients(connection: Database, user: CurrentUser):
    return service.list_user_clients(connection, user)


@router.post("/user-clients", response_model=schema.UsuarioCliente, status_code=201)
def create_client_assignment(payload: schema.CrearUsuarioCliente, connection: Database, user: CurrentUser):
    """Asigna una cuenta existente a un cliente; no crea la cuenta ni accesos por vista.

    Para crear una cuenta con sus accesos iniciales, usa POST /users/client.
    """
    return service.create_client_assignment(connection, user, payload)


@router.put("/user-clients/{assignment_id}", response_model=schema.UsuarioCliente)
def save_user_client(assignment_id: str, payload: schema.GuardarUsuarioCliente, connection: Database, user: CurrentUser):
    matching(assignment_id, payload.id_usuario_cliente)
    return service.save_user_client(connection, user, payload)


@router.get("/view-accesses", response_model=list[schema.AccesoVista])
def list_view_accesses(connection: Database, user: CurrentUser):
    return service.list_view_accesses(connection, user)


@router.put("/view-accesses/{access_id}", response_model=schema.AccesoVista)
def save_view_access(access_id: str, payload: schema.GuardarAccesoVista, connection: Database, user: CurrentUser):
    matching(access_id, payload.id_acceso_vista)
    return service.save_view_access(connection, user, payload)


@router.get("/auth/access", response_model=AccessResponse)
def check_access(connection: Database, user: CurrentUser,
                 id_cliente: int = Query(),
                 id_local: int = Query(),
                 vista: str = Query(min_length=1, max_length=64), exportar: bool = False):
    return service.require_access(connection, user, id_cliente, id_local, vista, exportar)
