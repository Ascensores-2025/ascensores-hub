from dataclasses import dataclass

from sqlalchemy import func, and_, exists, or_, select, case, literal
from src.core.roles import CLIENT_ROLES
from src.models.identidad_acceso import AccesoVista, Rol, Usuario, UsuarioCliente, Vista
from src.models.clientes import Cliente, Local
from src.models.usuario_portal import UsuarioAutenticado
from .persistence import locked


def list_roles(db):
    return list(db.scalars(select(Rol).where(Rol.codigo.in_(CLIENT_ROLES), Rol.eliminado.is_(False))
                           .order_by(Rol.codigo)))


def list_views(db, active_only=False):
    query = select(Vista).order_by(Vista.codigo)
    if active_only:
        query = query.where(Vista.eliminado.is_(False))
    return list(db.scalars(query))


def lock_view(db, identifier):
    return locked(db, Vista, identifier)


def get_assignment(db, identifier):
    return db.get(UsuarioCliente, identifier)


def lock_assignment(db, identifier):
    return locked(db, UsuarioCliente, identifier)


def lock_grant(db, identifier):
    return locked(db, AccesoVista, identifier)


def list_assignments(db):
    return list(db.scalars(select(UsuarioCliente).order_by(UsuarioCliente.id_usuario_cliente)))


def list_grants(db):
    return list(db.scalars(select(AccesoVista).order_by(AccesoVista.id_acceso_vista)))


def lock_user_assignments(db, user_id):
    return list(db.scalars(select(UsuarioCliente).where(UsuarioCliente.id_usuario == user_id)
                           .order_by(UsuarioCliente.id_usuario_cliente).with_for_update()))


def lock_active_grants(db, assignment_id):
    return list(db.scalars(select(AccesoVista).where(
        AccesoVista.id_usuario_cliente == assignment_id, AccesoVista.eliminado.is_(False))
        .order_by(AccesoVista.id_acceso_vista).with_for_update()
        .execution_options(populate_existing=True)))


def active_assignment(db, user_id, client_id):
    return db.scalar(select(UsuarioCliente).where(
        UsuarioCliente.id_usuario == user_id, UsuarioCliente.id_cliente == client_id,
        UsuarioCliente.eliminado.is_(False)))


def active_assignments(db, user_id):
    return list(db.scalars(select(UsuarioCliente).join(Cliente).where(
        UsuarioCliente.id_usuario == user_id, UsuarioCliente.eliminado.is_(False),
        UsuarioCliente.fecha_deshabilitacion.is_(None),
        Cliente.eliminado.is_(False), func.lower(func.trim(Cliente.estado)) == "activo").order_by(UsuarioCliente.id_cliente)))


def has_client_assignment(db, user_id, code):
    return bool(db.scalar(select(UsuarioCliente.id_usuario_cliente).join(Cliente).where(
        UsuarioCliente.id_usuario == user_id, UsuarioCliente.eliminado.is_(False), UsuarioCliente.fecha_deshabilitacion.is_(None),
        Cliente.eliminado.is_(False), func.lower(func.trim(Cliente.estado)) == "activo", Cliente.id_cliente == code)))


def session_grants(db, assignment):
    return db.execute(select(AccesoVista, Vista.codigo).join(Local).join(
        Vista, Vista.id_vista == AccesoVista.id_vista).where(
        AccesoVista.id_usuario_cliente == assignment.id_usuario_cliente,
        AccesoVista.eliminado.is_(False), Local.eliminado.is_(False),
        Local.id_cliente == select(Cliente.id_cliente).where(Cliente.id == assignment.id_cliente).scalar_subquery(), Vista.eliminado.is_(False))).all()


def exportable_location_ids(db, user, view, local_ids):
    return resolve_scope(db, user, view).exportable.intersection(local_ids)


def current_role(db, user):
    return db.scalar(select(Rol.codigo).join(Usuario, Usuario.id_rol == Rol.id_rol).where(
        Usuario.id_usuario == user.id_usuario, Usuario.estado == "activo", Usuario.eliminado.is_(False), Rol.eliminado.is_(False)))


def authorization_role(db, user):
    if isinstance(user, UsuarioAutenticado):
        return current_role(db, user)
    return getattr(user, "codigo_rol", None) or current_role(db, user)


def active_view(db, code):
    return db.scalar(select(Vista).where(Vista.codigo == code, Vista.eliminado.is_(False)))


def view_scope_client_ids(db, user, view):
    return {client.id for client in resolve_scope(db, user, view).clients}


def view_scope_location_ids(db, user, view):
    return set(resolve_scope(db, user, view).local_ids)


def authorized_locations(db, user, view, client_id=None):
    return resolve_scope(db, user, view, [client_id] if client_id is not None else None).locations


def visible_clients(db, user):
    role = current_role(db, user)
    if role not in ("superadmin", "admin", "cliente"):
        return []
    query = select(Cliente).where(Cliente.eliminado.is_(False), func.lower(func.trim(Cliente.estado)) == "activo")
    if role in ("admin", "cliente"):
        grants = exists(select(AccesoVista.id_acceso_vista).join(Local, Local.id_local == AccesoVista.id_local)
                        .join(Vista, Vista.id_vista == AccesoVista.id_vista).where(
            AccesoVista.id_usuario_cliente == UsuarioCliente.id_usuario_cliente,
            Local.id_cliente == Cliente.id_cliente, Local.eliminado.is_(False),
            Vista.eliminado.is_(False), AccesoVista.eliminado.is_(False))).correlate(UsuarioCliente, Cliente)
        query = query.where(exists(select(UsuarioCliente.id_usuario_cliente).where(
            UsuarioCliente.id_usuario == user.id_usuario, UsuarioCliente.id_cliente == Cliente.id,
            UsuarioCliente.eliminado.is_(False),
            or_(UsuarioCliente.tipo_acceso == "completo", and_(UsuarioCliente.tipo_acceso == "parcial", grants)))))
    return list(db.scalars(query.order_by(Cliente.razon_social, Cliente.id_cliente)))

@dataclass
class ViewScope:
    clients: list[Cliente]
    locations: list[Local]
    exportable: set[int]
    role: str | None = None

    @property
    def local_ids(self):
        return [local.id_local for local in self.locations]


def resolve_scope(db, user, view, client_ids=None):
    role = authorization_role(db, user)
    if role not in ("superadmin", "admin", "cliente"):
        return ViewScope([], [], set(), role)

    active_client = and_(Cliente.eliminado.is_(False), func.lower(func.trim(Cliente.estado)) == "activo")
    query = (select(Cliente, Local).join_from(Cliente, Vista, and_(
        Vista.codigo == view, Vista.eliminado.is_(False)))
        .outerjoin(Local, and_(Local.id_cliente == Cliente.id_cliente, Local.eliminado.is_(False)))
        .where(active_client))
    if role == "superadmin":
        query = query.add_columns(literal(True))
    else:
        assigned = and_(UsuarioCliente.id_usuario == user.id_usuario, UsuarioCliente.eliminado.is_(False))
        if view == "correctivos":
            first = (select(UsuarioCliente.id_cliente).join(Cliente)
                     .where(assigned, active_client).order_by(UsuarioCliente.id_cliente).limit(1)
                     .correlate(None).scalar_subquery())
            query = query.where(Cliente.id == first)
        query = (query.join(UsuarioCliente, and_(assigned, UsuarioCliente.id_cliente == Cliente.id,
                      UsuarioCliente.fecha_deshabilitacion.is_(None)))
                 .outerjoin(AccesoVista, and_(
                     AccesoVista.id_usuario_cliente == UsuarioCliente.id_usuario_cliente,
                     AccesoVista.id_local == Local.id_local, AccesoVista.id_vista == Vista.id_vista,
                     AccesoVista.eliminado.is_(False), AccesoVista.fecha_deshabilitacion.is_(None))))
        complete = UsuarioCliente.tipo_acceso == "completo"
        query = query.where(or_(complete, and_(UsuarioCliente.tipo_acceso == "parcial",
                            AccesoVista.id_acceso_vista.is_not(None)))).add_columns(
            case((complete, UsuarioCliente.permite_exportar), else_=AccesoVista.permite_exportar))
    if client_ids:
        query = query.where(Cliente.id.in_(client_ids))
    rows = db.execute(query.order_by(Cliente.razon_social, Cliente.id_cliente, Local.nombre, Local.id_local))
    clients, locations, exportable = {}, {}, set()
    for client, local, can_export in rows:
        clients[client.id] = client
        if local is not None:
            locations[local.id_local] = local
            if can_export:
                exportable.add(local.id_local)
    return ViewScope(list(clients.values()), list(locations.values()), exportable, role)
