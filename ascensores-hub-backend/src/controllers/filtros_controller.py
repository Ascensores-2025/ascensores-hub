from fastapi import APIRouter, Query

from src.schemas.filtros import FiltrosVista
from src.services import filtros_service
from .dependencies import CurrentUser, Database

router = APIRouter(tags=["filtros"])


@router.get("/filters", response_model=FiltrosVista)
def list_filters(db: Database, user: CurrentUser, view: str = Query(""), cliente_id: int | None = Query(None), solo_clientes: bool = False):
    return filtros_service.list_filters(db, user, view, cliente_id, clients_only=solo_clientes)
