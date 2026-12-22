from datetime import UTC, datetime
from src.errors import AppError
from src.core import error_codes as errors
from src.schemas.responses import AccessResponse
from src.models.identidad_acceso import AccesoVista, Rol, UsuarioCliente, Vista
from src.repositories import acceso_repository, cliente_repository, usuario_repository, persistence
from .mutations import mutation, required, apply
from .auditoria_service import audit_change, record_event
from .row_audit import stamp
from .sesion_service import revoke_sessions


def current_role(db, user):
    return acceso_repository.authorization_role(db, user)


@persistence.persist_denial
def require_admin(db, user):
    if current_role(db, user) != "superadmin":
        record_event(db, user, "administracion.acceder", "denegado")
        raise AppError(errors.ADMIN_REQUIRED)


def authorized_locations(db, user, view, client_id=None):
    return acceso_repository.authorized_locations(db, user, view, client_id)


def visible_clients(db, user):
    return acceso_repository.visible_clients(db, user)


@persistence.persist_result
def require_access(db, user, client_id, local_id, view, export=False):
    scope = acceso_repository.resolve_scope(db, user, view, [client_id])
    allowed = local_id in (scope.exportable if export else scope.local_ids)
    record_event(db, user, "acceso.validar", "permitido" if allowed else "denegado", "local", local_id,
                 {"id_cliente": client_id, "vista": view, "exportar": export})
    if not allowed:
        raise AppError(errors.ACCESS_DENIED)
    return AccessResponse(permitido=True)


def list_roles(db, user):
    require_admin(db, user)
    return acceso_repository.list_roles(db)


@mutation("rol", "id_rol")
def save_role(db, user, payload):
    users = usuario_repository.lock_role_users(db, payload.id_rol)
    row = usuario_repository.lock_role(db, payload.id_rol)
    validate_role(user, payload, row, users)
    if payload.eliminado:
        revoke_sessions(db, usuario_repository.role_user_ids(db, payload.id_rol), "rol_desactivado", user.id_usuario)
    if row is None:
        row = Rol()
        persistence.add(db, row)
    return apply(row, payload)


def list_views(db, user):
    if user.codigo_rol == "superadmin":
        require_admin(db, user)
    return acceso_repository.list_views(db, active_only=True)


@mutation("vista", "id_vista")
def save_view(db, user, payload):
    row = acceso_repository.lock_view(db, payload.id_vista)
    validate_view(payload, row)
    if row is None:
        row = Vista()
        persistence.add(db, row)
    return apply(row, payload)


def list_user_clients(db, user):
    require_admin(db, user)
    return acceso_repository.list_assignments(db)


@mutation("usuario_cliente", "id_usuario_cliente")
def create_client_assignment(db, user, payload):
    account = required(usuario_repository.lock_user(db, payload.id_usuario), "Usuario")
    role = required(usuario_repository.lock_role(db, account.id_rol), "Rol")
    client = required(cliente_repository.lock_client(db, payload.id_cliente), "Cliente")
    validate_user_client(payload, None, account, role, client)
    now = datetime.now(UTC)
    row = UsuarioCliente(fecha_asignacion=now, fecha_deshabilitacion=now if payload.eliminado else None)
    return apply(persistence.add(db, row), payload)


@mutation("usuario_cliente", "id_usuario_cliente")
def save_user_client(db, user, payload):
    account = required(usuario_repository.lock_user(db, payload.id_usuario), "Usuario")
    role = required(usuario_repository.lock_role(db, account.id_rol), "Rol")
    client = required(cliente_repository.lock_client(db, payload.id_cliente), "Cliente")
    row = required(acceso_repository.lock_assignment(db, payload.id_usuario_cliente), "Asignacion")
    validate_user_client(payload, row, account, role, client)
    now = datetime.now(UTC)
    if payload.tipo_acceso == "completo" or payload.eliminado:
        grants = acceso_repository.lock_active_grants(db, payload.id_usuario_cliente)
        for grant in grants:
            grant.eliminado = True
            grant.fecha_deshabilitacion = now
            stamp(grant, user.id_usuario, now)
            record_event(db, user, "administracion.desactivar_acceso", "permitido", "acceso_vista", grant.id_acceso_vista, audit_change(grant, "acceso_vista"))
    row.fecha_deshabilitacion = now if payload.eliminado else None
    if not payload.eliminado and (row.fecha_asignacion is None or row.eliminado):
        row.fecha_asignacion = now
    return apply(row, payload)


def list_view_accesses(db, user):
    require_admin(db, user)
    return acceso_repository.list_grants(db)


@mutation("acceso_vista", "id_acceso_vista")
def save_view_access(db, user, payload):
    assignment = required(acceso_repository.get_assignment(db, payload.id_usuario_cliente), "Asignacion")
    account = required(usuario_repository.lock_user(db, assignment.id_usuario), "Usuario")
    role = required(usuario_repository.lock_role(db, account.id_rol), "Rol")
    client = required(cliente_repository.lock_client(db, assignment.id_cliente), "Cliente")
    assignment = required(acceso_repository.lock_assignment(db, payload.id_usuario_cliente), "Asignacion")
    local = required(cliente_repository.lock_local(db, payload.id_local), "Local")
    view = required(acceso_repository.lock_view(db, payload.id_vista), "Vista")
    row = acceso_repository.lock_grant(db, payload.id_acceso_vista)
    validate_view_access(payload, row, assignment, account, role, client, local, view)
    now = datetime.now(UTC)
    if row is None:
        row = AccesoVista(fecha_asignacion=now)
        persistence.add(db, row)
    if not payload.eliminado and (row.fecha_asignacion is None or row.eliminado):
        row.fecha_asignacion = now
    row.fecha_deshabilitacion = now if payload.eliminado else None
    return apply(row, payload)


def validate_role(user, payload, row, users):
    if row and row.codigo != payload.codigo:
        raise AppError(errors.ROLE_CODE_IMMUTABLE)
    if payload.eliminado and any(item.id_usuario == user.id_usuario for item in users):
        raise AppError(errors.SELF_ROLE_DEACTIVATION)


def validate_view(payload, row):
    if row and row.codigo != payload.codigo:
        raise AppError(errors.VIEW_CODE_IMMUTABLE)


def validate_user_client(payload, row, account, role, client):
    if role.codigo == "superadmin":
        raise AppError(errors.ADMIN_CLIENT_ASSIGNMENT)
    if row and (row.id_usuario != payload.id_usuario or row.id_cliente != payload.id_cliente):
        raise AppError(errors.ASSIGNMENT_IDENTITY_IMMUTABLE)
    if not payload.eliminado and ((client.eliminado or (client.estado or "").strip().lower() != "activo") or role.eliminado or account.eliminado or account.estado != "activo"):
        raise AppError(errors.ASSIGNMENT_INACTIVE_RECORDS)


def validate_view_access(payload, row, assignment, account, role, client, local, view):
    if local.id_cliente != client.id_cliente:
        raise AppError(errors.LOCAL_CLIENT_MISMATCH)
    if row and (row.id_usuario_cliente, row.id_local, row.id_vista) != (payload.id_usuario_cliente, payload.id_local, payload.id_vista):
        raise AppError(errors.ACCESS_IDENTITY_IMMUTABLE)
    if not payload.eliminado and (assignment.tipo_acceso != "parcial" or assignment.eliminado or (client.eliminado or (client.estado or "").strip().lower() != "activo") or local.eliminado or view.eliminado or account.eliminado or account.estado != "activo" or role.eliminado or role.codigo not in ("admin", "cliente")):
        raise AppError(errors.ACCESS_INACTIVE_RECORDS)
