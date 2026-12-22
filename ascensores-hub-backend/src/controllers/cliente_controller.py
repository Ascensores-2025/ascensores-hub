from fastapi import APIRouter, Query
from .dependencies import CurrentUser, Database
from .validation import matching
from src.schemas import clientes as schema
from src.services import cliente_service as service

router = APIRouter(tags=["cliente"])


@router.get("/clients", response_model=list[schema.Cliente])
def list_clients(connection: Database, user: CurrentUser):
    return service.list_clients(connection, user)


@router.get("/clients/page", response_model=schema.PaginaClientes)
def page_clients(connection: Database, user: CurrentUser,
                 limit: int = Query(default=10, ge=1, le=100),
                 offset: int = Query(default=0, ge=0)):
    return service.page_clients(connection, user, limit, offset, active_only=True)


@router.get("/clients/search", response_model=schema.PaginaClientes)
def search_clients(connection: Database, user: CurrentUser,
                   q: str = Query(min_length=1, max_length=100),
                   limit: int = Query(default=10, ge=1, le=100),
                   offset: int = Query(default=0, ge=0)):
    return service.page_clients(connection, user, limit, offset, q, active_only=True)


@router.get("/clients/options", response_model=schema.PaginaClientes)
def client_options(connection: Database, user: CurrentUser,
                   q: str = Query(default="", max_length=100),
                   limit: int = Query(default=20, ge=1, le=100),
                   offset: int = Query(default=0, ge=0)):
    return service.page_clients(connection, user, limit, offset, q, active_only=True)


@router.get("/clients/user-options")
def user_client_options(connection: Database, user: CurrentUser,
                        q: str = Query(default="", max_length=100),
                        limit: int = Query(default=20, ge=1, le=100),
                        offset: int = Query(default=0, ge=0)):
    from src.services.acceso_service import require_admin
    from src.repositories import cliente_repository
    from src.models.clientes import Cliente
    from sqlalchemy import select, func
    require_admin(connection, user)
    query = cliente_repository._client_query(q, active_only=True)
    total = connection.scalar(select(func.count()).select_from(query.order_by(None).subquery()))
    rows = connection.execute(query.with_only_columns(Cliente.id, Cliente.id_cliente, Cliente.razon_social, Cliente.numero_documento, Cliente.documento).limit(limit).offset(offset)).all()
    return {"items": [{"id": row.id, "id_cliente": row.id_cliente, "razon_social": row.razon_social, "numero_documento": row.numero_documento, "documento": row.documento} for row in rows], "total": total, "limit": limit, "offset": offset}


@router.get("/clients/{client_id}", response_model=schema.Cliente)
def get_client(client_id: int, connection: Database, user: CurrentUser):
    return service.get_client(connection, user, client_id)


@router.put("/clients/{client_id}", response_model=schema.Cliente)
def save_client(client_id: int, payload: schema.GuardarCliente, connection: Database, user: CurrentUser):
    matching(client_id, payload.id)
    return service.save_client(connection, user, payload)


@router.patch("/clients/{client_id}", response_model=schema.Cliente)
def update_client(client_id: int, payload: schema.CambioEstadoCliente, connection: Database, user: CurrentUser):
    return service.update_client_status(connection, user, client_id, payload.estado)


@router.get("/locals", response_model=list[schema.Local])
def list_locals(connection: Database, user: CurrentUser, view: str = "resumen", client_id: str | None = None):
    return service.list_locals(connection, user, view, client_id)


@router.put("/locals/{local_id}", response_model=schema.Local)
def save_local(local_id: int, payload: schema.GuardarLocal, connection: Database, user: CurrentUser):
    matching(local_id, payload.id_local)
    return service.save_local(connection, user, payload)


@router.post("/locals", response_model=schema.Local, status_code=201)
def create_local(payload: schema.CrearLocal, connection: Database, user: CurrentUser):
    return service.create_local(connection, user, payload)
