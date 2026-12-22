from datetime import datetime
from zoneinfo import ZoneInfo

from src.core import error_codes as errors
from src.errors import AppError
from src.schemas.filtros import (
    FiltrosVista, ClienteFiltro, LocacionFiltro, CatalogosFiltros,
    SeleccionInicialFiltros, DisponibilidadFiltros,
)
from src.repositories import acceso_repository, correctivo_repository, dashboard_repository, filtros_repository


VIEWS = {"resumen", "maquina", "emergencias", "preventivos", "correctivos"}
ACTIVITY_VIEWS = {"resumen", "emergencias", "preventivos", "correctivos"}
DASHBOARDS = {"emergencias", "resumen"}


def list_filters(db, user, view, client_id=None, *, clients_only=False):
    if view not in VIEWS:
        raise AppError(errors.FILTER_VIEW_INVALID)
    access_view = "maquinas" if view == "maquina" else view
    if acceso_repository.active_view(db, access_view) is None:
        raise AppError(errors.FILTER_VIEW_INVALID)

    scope = acceso_repository.resolve_scope(db, user, access_view, [client_id] if client_id is not None else None)
    if not scope.clients and (client_id is not None or scope.role != "superadmin"):
        raise AppError(errors.FILTER_SCOPE_DENIED)
    return build_filters(db, view, scope, clients_only=clients_only)


def build_filters(db, view, scope, *, clients_only=False, clients=None):
    clients = scope.clients if clients is None else clients
    locations = [] if clients_only else scope.locations
    local_ids = scope.local_ids
    catalogs = CatalogosFiltros(maquinas=[], estados=[], anios=[])
    if not clients_only and (local_ids or view in {"preventivos", "correctivos", "maquina"}):
        catalog_view = "maquina" if view in {"resumen", "emergencias"} else view
        catalogs = filtros_repository.load_catalogs(db, catalog_view, local_ids)
        if view == "correctivos" and local_ids:
            catalogs.anios = sorted(set(catalogs.anios) | correctivo_repository.negotiation_years(db, local_ids))
    has_activity = bool(catalogs.anios)
    today = datetime.now(ZoneInfo("America/Lima"))
    if not clients_only and view in DASHBOARDS:
        years = dashboard_repository.dashboard_years(db, view, local_ids) if local_ids else set()
        has_activity = bool(years)
        catalogs.anios = sorted(years | {today.year})
        if view == "emergencias":
            catalogs.estados = dashboard_repository.emergency_states(db)
    return FiltrosVista(
        vista=view,
        clientes=[ClienteFiltro(id=row.id, id_cliente=row.id_cliente,
                                numero_documento=row.numero_documento, nombre=row.razon_social)
                  for row in clients],
        locaciones=[LocacionFiltro(id_local=row.id_local, id_cliente=row.id_cliente, nombre=row.nombre)
                    for row in locations],
        maquinas=catalogs.maquinas, estados=catalogs.estados, anios=catalogs.anios,
        meses=list(range(1, 13)) if view in ACTIVITY_VIEWS else [],
        seleccion_inicial=SeleccionInicialFiltros(locaciones=[], maquinas=[], anios=[today.year] if view in DASHBOARDS else [],
                                                     meses=[today.month] if view in DASHBOARDS else [], estados=[]),
        disponibilidad=DisponibilidadFiltros(maquinas=bool(catalogs.maquinas),
                                             estados=bool(catalogs.estados), periodos=bool(catalogs.anios)),
        contenido_disponible=bool(catalogs.maquinas or has_activity),
    )


def dashboard_scope(db, user, view, client_id):
    if acceso_repository.active_view(db, view) is None:
        raise AppError(errors.FILTER_VIEW_INVALID)
    scope = acceso_repository.resolve_scope(db, user, view)
    if not scope.clients and scope.role != "superadmin":
        raise AppError(errors.FILTER_SCOPE_DENIED)
    selected = next((client for client in scope.clients if client.id == client_id), None)
    if client_id is not None and selected is None and scope.role != "superadmin":
        raise AppError(errors.FILTER_SCOPE_DENIED)
    if selected is None and scope.clients:
        selected = scope.clients[0]
    locations = [local for local in scope.locations if selected and local.id_cliente == selected.id_cliente]
    exportable = scope.exportable.intersection(local.id_local for local in locations)
    selected_scope = acceso_repository.ViewScope([selected] if selected else [], locations, exportable, scope.role)
    filters = build_filters(db, view, selected_scope, clients=scope.clients)
    return selected.id if selected else None, selected_scope, filters
