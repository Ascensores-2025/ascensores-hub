from sqlalchemy import select

from src.core.roles import CLIENT_ROLES
from src.models.identidad_acceso import AccesoVista, Rol, Usuario, UsuarioCliente
from src.models.clientes import Local
from .persistence import locked


def list_users(db):
    query = (select(Usuario).join(Rol, Rol.id_rol == Usuario.id_rol)
             .where(Rol.codigo.in_(CLIENT_ROLES)).order_by(Usuario.nombre_usuario))
    return list(db.scalars(query))


def lock_user(db, identifier):
    return locked(db, Usuario, identifier)


def get_role(db, identifier):
    return db.get(Rol, identifier)


def lock_role(db, identifier):
    return locked(db, Rol, identifier)


def lock_role_users(db, role_id):
    return list(db.scalars(select(Usuario).where(Usuario.id_rol == role_id)
                           .order_by(Usuario.id_usuario).with_for_update()))


def lock_client_users(db, client_id):
    identifiers = select(UsuarioCliente.id_usuario).where(UsuarioCliente.id_cliente == client_id)
    return list(db.scalars(select(Usuario).where(Usuario.id_usuario.in_(identifiers))
                           .order_by(Usuario.id_usuario).with_for_update()))


def role_user_ids(db, role_id):
    return list(db.scalars(select(Usuario.id_usuario).where(Usuario.id_rol == role_id)))


def client_user_ids(db, client_id):
    return list(db.scalars(select(UsuarioCliente.id_usuario).where(UsuarioCliente.id_cliente == client_id)))


def client_users(db, client_id):
    return db.execute(select(Usuario, UsuarioCliente, Rol.codigo).join(
        UsuarioCliente, UsuarioCliente.id_usuario == Usuario.id_usuario).join(
        Rol, Rol.id_rol == Usuario.id_rol).where(
        UsuarioCliente.id_cliente == client_id, UsuarioCliente.eliminado.is_(False),
        UsuarioCliente.fecha_deshabilitacion.is_(None), Usuario.eliminado.is_(False),
        Rol.eliminado.is_(False)).order_by(Usuario.nombre_completo)).all()


def client_user_locations(db, client_id, client_code):
    return db.execute(select(AccesoVista.id_usuario_cliente, Local.id_local, Local.nombre).join(
        Local, Local.id_local == AccesoVista.id_local).join(
        UsuarioCliente, UsuarioCliente.id_usuario_cliente == AccesoVista.id_usuario_cliente).where(
        UsuarioCliente.id_cliente == client_id, UsuarioCliente.eliminado.is_(False),
        AccesoVista.eliminado.is_(False), AccesoVista.fecha_deshabilitacion.is_(None),
        Local.eliminado.is_(False), Local.id_cliente == client_code).distinct()).all()


def client_locations(db, client_code):
    return db.execute(select(Local.id_local, Local.nombre).where(
        Local.id_cliente == client_code, Local.eliminado.is_(False))
        .order_by(Local.nombre, Local.id_local)).all()


def get_user(db, user_id):
    return db.get(Usuario, user_id)


def lock_assignment_grants(db, assignment_id):
    return list(db.scalars(select(AccesoVista).where(
        AccesoVista.id_usuario_cliente == assignment_id)
        .order_by(AccesoVista.id_acceso_vista).with_for_update()))
