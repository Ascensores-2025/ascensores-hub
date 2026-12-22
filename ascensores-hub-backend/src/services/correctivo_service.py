from src.repositories import acceso_repository, correctivo_repository
from src.services.filtros_service import dashboard_scope


def list_page(db, user, **filters):
    scope = acceso_repository.resolve_scope(db, user, "correctivos", filters.get("cliente_ids"))
    return correctivo_repository.list_page(db, scope.local_ids, **filters)


def summary(db, user, **filters):
    scope = acceso_repository.resolve_scope(db, user, "correctivos", filters.get("cliente_ids"))
    return correctivo_repository.summary(db, scope.local_ids, **filters)


def request_detail(db, user, request_id, **filters):
    scope = acceso_repository.resolve_scope(db, user, "correctivos", filters.get("cliente_ids"))
    return correctivo_repository.request_detail(db, scope.local_ids, request_id, **filters)


def dashboard(db, user, client_id, filters):
    selected, scope, metadata = dashboard_scope(db, user, "correctivos", client_id)
    query = {**filters, "cliente_ids": [selected] if selected is not None else None}
    return {
        "cliente_id": selected,
        "filtros": metadata,
        "pagina": correctivo_repository.list_page(db, scope.local_ids, limit=24, offset=0,
                                                   sort_by="nro_tarea", sort_order="desc", **query),
        "resumen": correctivo_repository.summary(db, scope.local_ids, **query),
    }
