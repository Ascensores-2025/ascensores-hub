from uuid import uuid4
from datetime import UTC, datetime

from src.models.identidad_acceso import Usuario, UsuarioCliente, AccesoVista
from src.schemas.identidad_acceso.usuario import (
    EditorUsuarioCliente, UsuarioClienteResumen, UsuarioEditor, LocalEditor, VistaEditor, AccesoInicial,
)
from src.repositories import acceso_repository, usuario_repository, cliente_repository
from src.errors import AppError
from src.core.passwords import hash_password
from src.repositories import persistence
from src.core import error_codes as errors
from src.core.roles import CLIENT_ROLES
from .mutations import mutation, apply, required
from .sesion_service import revoke_sessions
from .row_audit import stamp
from .auditoria_service import audit_change, record_event
from .acceso_service import require_admin


def list_users(db, user):
    require_admin(db, user)
    return usuario_repository.list_users(db)


@mutation("usuario", "id_usuario")
def save_user(db, user, payload):
    row = usuario_repository.lock_user(db, payload.id_usuario)
    previous_role = usuario_repository.get_role(db, row.id_rol) if row is not None else None
    role = usuario_repository.lock_role(db, payload.id_rol)
    validate_user(payload, row, role, previous_role)
    if row is None:
        row = Usuario(emisor_identidad="local", sujeto_identidad=payload.id_usuario)
        persistence.add(db, row)
    elif row.id_rol != payload.id_rol or payload.estado != "activo" or payload.eliminado or payload.contrasena is not None:
        revoke_sessions(db, [row.id_usuario], "usuario_actualizado", user.id_usuario)
    if payload.contrasena is not None:
        row.contrasena_hash = hash_password(payload.contrasena)
    return apply(row, payload, excluded=("contrasena",))


def validate_web_roles(role, previous_role=None):
    if ((previous_role and previous_role.codigo == "superadmin")
            or (role and role.codigo == "superadmin")):
        raise AppError(errors.SUPERADMIN_SERVER_ONLY)
    if role is None:
        raise AppError(errors.ROLE_NOT_FOUND)
    if role.eliminado:
        raise AppError(errors.ROLE_INACTIVE)
    if role.codigo not in CLIENT_ROLES or (previous_role and previous_role.codigo not in CLIENT_ROLES):
        raise AppError(errors.ROLE_ENDPOINT_INVALID)


def validate_user(payload, row, role, previous_role=None):
    validate_web_roles(role, previous_role)
    if row is None and payload.contrasena is None:
        raise AppError(errors.PASSWORD_REQUIRED)
    if row is not None:
        if payload.contrasena is not None and row.emisor_identidad != "local":
            raise AppError(errors.EXTERNAL_IDENTITY_PASSWORD)
        if not payload.eliminado and payload.estado == "activo" and row.emisor_identidad == "local" and not row.contrasena_hash and payload.contrasena is None:
            raise AppError(errors.ACTIVE_USER_PASSWORD_REQUIRED)


def _new_user(db, payload):
    role = usuario_repository.lock_role(db, payload.id_rol)
    validate_web_roles(role)
    identifier = str(uuid4())
    return persistence.add(db, Usuario(
        id_usuario=identifier, id_rol=payload.id_rol,
        emisor_identidad="local", sujeto_identidad=identifier,
        nombre_usuario=payload.nombre_usuario, nombre_completo=payload.nombre_completo,
        correo=payload.correo, contrasena_hash=hash_password(payload.contrasena),
        estado=getattr(payload, "estado", "activo"), eliminado=False,
    ))


def _audit_created(db, actor, row, entity, identifier):
    stamp(row, actor.id_usuario)
    record_event(db, actor, "administracion.guardar", "permitido", entity, identifier, audit_change(row, entity))


@mutation("usuario", "id_usuario")
def create_user_with_client_access(db, user, payload):
    row = _new_user(db, payload)
    client = required(cliente_repository.lock_client(db, payload.id_cliente), "Cliente")
    if (client.eliminado or (client.estado or "").strip().lower() != "activo"):
        raise AppError(errors.CLIENT_INACTIVE)
    pairs = sorted((access.id_local, view) for access in payload.accesos for view in access.id_vistas)
    for local_id in sorted({access.id_local for access in payload.accesos}):
        local = required(cliente_repository.lock_local(db, local_id), "Local")
        if local.id_cliente != client.id_cliente:
            raise AppError(errors.LOCAL_CLIENT_MISMATCH)
        if local.eliminado:
            raise AppError(errors.ACCESS_INACTIVE_RECORDS)
    for view_id in sorted({view_id for _, view_id in pairs}):
        view = required(acceso_repository.lock_view(db, view_id), "Vista")
        if view.eliminado:
            raise AppError(errors.ACCESS_INACTIVE_RECORDS)
    now = datetime.now(UTC)
    assignment = persistence.add(db, UsuarioCliente(
        id_usuario_cliente=str(uuid4()), id_usuario=row.id_usuario, usuario=row, id_cliente=client.id,
        tipo_acceso="parcial", permite_exportar=False, eliminado=False, fecha_asignacion=now,
    ))
    _audit_created(db, user, assignment, "usuario_cliente", assignment.id_usuario_cliente)
    for local_id, view_id in pairs:
        grant = persistence.add(db, AccesoVista(
            id_acceso_vista=str(uuid4()), id_usuario_cliente=assignment.id_usuario_cliente, asignacion=assignment,
            id_local=local_id, id_vista=view_id, permite_exportar=False, eliminado=False, fecha_asignacion=now,
        ))
        _audit_created(db, user, grant, "acceso_vista", grant.id_acceso_vista)
    return row


def list_client_users(db, user, client_id):
    require_admin(db, user)
    client = required(cliente_repository.get_client(db, client_id), "Cliente")
    rows = usuario_repository.client_users(db, client_id)
    grants = usuario_repository.client_user_locations(db, client_id, client.id_cliente)
    locations = {}
    for assignment_id, _local_id, name in grants:
        locations.setdefault(assignment_id, []).append(name)
    complete_locations = [name for _, name in usuario_repository.client_locations(db, client.id_cliente)]
    return [
        UsuarioClienteResumen(
            id_usuario=account.id_usuario, id_rol=account.id_rol,
            nombre_completo=account.nombre_completo, nombre_usuario=account.nombre_usuario,
            correo=account.correo, estado=account.estado, codigo_rol=role,
            locaciones=complete_locations if assignment.tipo_acceso == "completo"
            else sorted(locations.get(assignment.id_usuario_cliente, [])),
        )
        for account, assignment, role in rows
    ]


def user_editor(db, user, client_id, user_id=None):
    require_admin(db, user)
    client = required(cliente_repository.get_client(db, client_id), "Cliente")
    if client.eliminado or (client.estado or "").strip().lower() != "activo":
        raise AppError(errors.CLIENT_INACTIVE)
    locals_ = usuario_repository.client_locations(db, client.id_cliente)
    views = acceso_repository.list_views(db, active_only=True)
    selected = set()
    account = None
    assignment = None
    if user_id is not None:
        account = required(usuario_repository.get_user(db, user_id), "Usuario")
        assignment = required(acceso_repository.active_assignment(db, user_id, client_id), "Asignacion")
        if account.eliminado or assignment.fecha_deshabilitacion is not None:
            raise AppError(errors.RECORD_NOT_FOUND, label="Asignacion")
        selected = {(grant.id_local, grant.id_vista) for grant, _ in acceso_repository.session_grants(db, assignment) if grant.fecha_deshabilitacion is None}
    return EditorUsuarioCliente(
        locales=[LocalEditor(id_local=local_id, nombre=name) for local_id, name in locals_],
        vistas=[VistaEditor.model_validate(view) for view in views],
        accesos=[
            AccesoInicial(id_local=local_id, id_vistas=[
                view.id_vista for view in views
                if (local_id, view.id_vista) in selected or (assignment and assignment.tipo_acceso == "completo")
            ])
            for local_id, _ in locals_
        ],
        usuario=UsuarioEditor.model_validate(account) if account else None,
    )


@mutation("usuario", "id_usuario")
def update_client_user(db, user, payload):
    account = required(usuario_repository.lock_user(db, payload.id_usuario), "Usuario")
    previous_role = usuario_repository.get_role(db, account.id_rol)
    role = usuario_repository.lock_role(db, payload.id_rol)
    validate_user(payload, account, role, previous_role)
    assignments = acceso_repository.lock_user_assignments(db, payload.id_usuario)
    client = required(cliente_repository.lock_client(db, payload.id_cliente), "Cliente")
    if client.eliminado or (client.estado or "").strip().lower() != "activo":
        raise AppError(errors.CLIENT_INACTIVE)
    assignment = next((a for a in assignments if a.id_cliente == client.id and not a.eliminado and a.fecha_deshabilitacion is None), None)
    assignment = required(assignment, "Asignacion")
    pairs = {(a.id_local, view) for a in payload.accesos for view in a.id_vistas}
    for local_id in sorted({a.id_local for a in payload.accesos}):
        local = required(cliente_repository.lock_local(db, local_id), "Local")
        if local.id_cliente != client.id_cliente:
            raise AppError(errors.LOCAL_CLIENT_MISMATCH)
        if local.eliminado:
            raise AppError(errors.ACCESS_INACTIVE_RECORDS)
    for view_id in sorted({view for _, view in pairs}):
        view = required(acceso_repository.lock_view(db, view_id), "Vista")
        if view.eliminado:
            raise AppError(errors.ACCESS_INACTIVE_RECORDS)
    grants = usuario_repository.lock_assignment_grants(db, assignment.id_usuario_cliente)
    existing = {(g.id_local, g.id_vista): g for g in grants}
    old_pairs = {pair for pair, g in existing.items() if not g.eliminado and g.fecha_deshabilitacion is None}
    was_complete = assignment.tipo_acceso == "completo"
    now = datetime.now(UTC)
    export_all = assignment.permite_exportar if was_complete else False
    assignment.tipo_acceso = "parcial"
    stamp(assignment, user.id_usuario, now)
    if was_complete:
        record_event(db, user, "administracion.guardar", "permitido", "usuario_cliente", assignment.id_usuario_cliente, audit_change(assignment, "usuario_cliente"))
    for pair, grant in existing.items():
        active = pair in pairs
        if active != (not grant.eliminado and grant.fecha_deshabilitacion is None) or (active and was_complete and grant.permite_exportar != export_all):
            if active and was_complete:
                grant.permite_exportar = export_all
            grant.eliminado = not active
            grant.fecha_deshabilitacion = None if active else now
            if active:
                grant.fecha_asignacion = now
            stamp(grant, user.id_usuario, now)
            record_event(db, user, "administracion.guardar", "permitido", "acceso_vista", grant.id_acceso_vista, audit_change(grant, "acceso_vista"))
    for local_id, view_id in sorted(pairs - set(existing)):
        grant = persistence.add(db, AccesoVista(id_acceso_vista=str(uuid4()), id_usuario_cliente=assignment.id_usuario_cliente, id_local=local_id, id_vista=view_id, permite_exportar=export_all, eliminado=False, fecha_asignacion=now))
        _audit_created(db, user, grant, "acceso_vista", grant.id_acceso_vista)
    if account.id_rol != payload.id_rol or payload.estado != "activo" or payload.contrasena is not None or was_complete or pairs != old_pairs:
        revoke_sessions(db, [account.id_usuario], "usuario_actualizado", user.id_usuario)
    if payload.contrasena is not None:
        account.contrasena_hash = hash_password(payload.contrasena)
    return apply(account, payload, excluded=("contrasena", "id_cliente", "accesos"))
