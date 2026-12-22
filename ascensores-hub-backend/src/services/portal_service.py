from src.repositories import acceso_repository, portal_repository


def list_activity(db, user, activity, view):
    scope = acceso_repository.resolve_scope(db, user, view)
    return portal_repository.list_activity(
        db, activity, scope.locations, admin=scope.role == "superadmin",
    )
