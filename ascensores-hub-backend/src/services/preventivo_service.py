from src.core import error_codes as errors
from src.errors import AppError
from src.repositories import acceso_repository, persistence, preventivo_repository
from src.services.auditoria_service import record_event
from src.services.filtros_service import dashboard_scope


@persistence.persist_denial
def list_page(db, user, *, export=False, nro_tarea=None, **filters):
    scope = acceso_repository.resolve_scope(db, user, "preventivos", filters.get("cliente_ids"))
    if export:
        selected = set(filters.get("local_filter_ids") or scope.local_ids)
        denied = next((local for local in scope.locations
                       if local.id_local in selected and local.id_local not in scope.exportable), None)
        if denied is not None:
            client_id = next(client.id for client in scope.clients if client.id_cliente == denied.id_cliente)
            record_event(db, user, "acceso.validar", "denegado", "local", denied.id_local,
                         {"id_cliente": client_id, "vista": "preventivos", "exportar": True})
            raise AppError(errors.ACCESS_DENIED)
    if nro_tarea is not None:
        filters["numero_registro"] = nro_tarea
    return preventivo_repository.list_page(db, scope.local_ids, **filters)


def summary(db, user, **filters):
    scope = acceso_repository.resolve_scope(db, user, "preventivos", filters.get("cliente_ids"))
    return preventivo_repository.summary(db, scope.local_ids, **filters)


def dashboard(db, user, client_id, filters):
    selected, scope, metadata = dashboard_scope(db, user, "preventivos", client_id)
    query = {
        **filters,
        "cliente_ids": [selected] if selected is not None else None,
    }
    years = query.pop("years")
    return {
        "cliente_id": selected,
        "filtros": metadata,
        "pagina": preventivo_repository.list_page(db, scope.local_ids, limit=24, offset=0,
                                                   sort_by="numero_registro", sort_order="desc", **query),
        "resumen": preventivo_repository.summary(db, scope.local_ids, years=years, **query),
    }
