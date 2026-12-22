from datetime import datetime, timedelta
from zoneinfo import ZoneInfo

from src.repositories import acceso_repository, dashboard_repository
from src.schemas.dashboard import OverviewWithFilters
from src.services.filtros_service import dashboard_scope


def emergency_page(db, user, client_id, limit, offset, years=None, months=None):
    scope = acceso_repository.resolve_scope(db, user, "emergencias", [client_id] if client_id else None)
    return _emergency_page_for_scope(db, scope, limit, offset, years, months)


def _emergency_page_for_scope(db, scope, limit, offset, years, months):
    page = dashboard_repository.emergency_page(db, scope.local_ids, limit, offset, years, months)
    for row in page["items"]:
        row["permite_exportar"] = row["id_local"] in scope.exportable
    return page


def overview(db, user, client_id, location_ids, period):
    scope = acceso_repository.resolve_scope(db, user, "resumen", [client_id] if client_id else None)
    local_ids = [value for value in scope.local_ids if not location_ids or value in location_ids]
    return _overview_for_locations(db, local_ids, period)


def overview_with_filters(db, user, client_id, location_ids, period):
    selected, scope, filters = dashboard_scope(db, user, "resumen", client_id)
    allowed_ids = scope.local_ids
    requested_ids = set(location_ids or [])
    local_ids = [value for value in allowed_ids if value in requested_ids] or allowed_ids
    data = _overview_for_locations(db, local_ids, period)
    return OverviewWithFilters(**data, cliente_id=selected, filtros=filters)


def emergency_dashboard(db, user, client_id, years, months):
    selected, scope, filters = dashboard_scope(db, user, "emergencias", client_id)
    return {
        "cliente_id": selected,
        "filtros": filters,
        "pagina": _emergency_page_for_scope(db, scope, 100, 0, years, months),
        "metricas": dashboard_repository.emergency_metrics(db, scope.local_ids, {"anios": years, "meses": months}),
    }


def _overview_for_locations(db, local_ids, period):
    lima = ZoneInfo("America/Lima")
    start = datetime.fromisoformat(period + "-01").replace(tzinfo=lima)
    index = start.year * 12 + start.month - 1
    def month_start(value):
        year, month = divmod(value, 12)
        return datetime(year, month + 1, 1, tzinfo=lima)
    end = month_start(index + 1)
    tomorrow = datetime.now(lima).replace(hour=0, minute=0, second=0, microsecond=0) + timedelta(days=1)
    return dashboard_repository.overview(db, local_ids, start, end, month_start(index - 11), min(end, tomorrow))


def emergency_metrics(db, user, filters):
    client_id = filters.pop("cliente_id")
    selected = filters.pop("local_ids")
    scope = acceso_repository.resolve_scope(db, user, "emergencias", [client_id] if client_id else None)
    local_ids = [local_id for local_id in scope.local_ids if not selected or local_id in selected]
    return dashboard_repository.emergency_metrics(db, local_ids, filters)
