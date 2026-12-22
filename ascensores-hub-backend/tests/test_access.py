import pytest
from fastapi import HTTPException

from src.models.security import AccesoVista, Cliente, Local, Rol, Usuario, UsuarioCliente, Vista
from src.models.usuario_portal import UsuarioAutenticado
from src.repositories.acceso_repository import view_scope_client_ids, view_scope_location_ids
from src.services.acceso_service import authorized_locations, require_access, require_admin, visible_clients
from src.services.sesion_service import token_digest


def add_account(db, *, role, user_id, username, state="activo"):
    account = Usuario(
        id_usuario=user_id, id_rol=role.id_rol, emisor_identidad="local", sujeto_identidad=user_id,
        nombre_usuario=username, nombre_completo=username.title(), correo=f"{username}@example.invalid",
        estado=state, contrasena_hash="test-hash",
    )
    db.add(account)
    return UsuarioAutenticado(user_id, None, username, username.title(), role.codigo)


def make_world(db):
    admin_role = Rol(codigo="superadmin", nombre="Administrador")
    client_role = Rol(codigo="cliente", nombre="Cliente")
    resumen = Vista(codigo="resumen", nombre="Resumen")
    maquinas = Vista(codigo="maquinas", nombre="Máquinas")
    client_a = Cliente(id_cliente="cliente-a", numero_documento="A", razon_social="Cliente A", estado="ACTIVO")
    client_b = Cliente(id_cliente="cliente-b", numero_documento="B", razon_social="Cliente B", estado="ACTIVO")
    local_a = Local(id_local=101, id_cliente=client_a.id_cliente, nombre="Centro", tipo_local="sede")
    local_b = Local(id_local=102, id_cliente=client_b.id_cliente, nombre="Centro", tipo_local="sede")
    db.add_all([admin_role, client_role, resumen, maquinas, client_a, client_b, local_a, local_b])
    db.flush()

    admin = add_account(db, role=admin_role, user_id="admin-user", username="admin")
    user = add_account(db, role=client_role, user_id="client-user", username="customer")
    full = UsuarioCliente(
        id_usuario_cliente="assignment-a", id_usuario=user.id_usuario,
        id_cliente=client_a.id, tipo_acceso="completo", permite_exportar=False,
    )
    partial = UsuarioCliente(
        id_usuario_cliente="assignment-b", id_usuario=user.id_usuario,
        id_cliente=client_b.id, tipo_acceso="parcial", permite_exportar=False,
    )
    db.add_all([full, partial])
    db.flush()
    db.add(AccesoVista(
        id_acceso_vista="grant-b-summary", id_usuario_cliente=partial.id_usuario_cliente,
        id_local=local_b.id_local, id_vista=resumen.id_vista, permite_exportar=True,
    ))
    db.flush()
    return {
        "admin_role": admin_role, "client_role": client_role, "resumen": resumen,
        "maquinas": maquinas, "client_a": client_a, "client_b": client_b,
        "local_a": local_a, "local_b": local_b, "admin": admin, "user": user,
        "full": full, "partial": partial,
    }


def test_access_is_scoped_per_client_view_and_export(db):
    world = make_world(db)
    user = world["user"]
    assert {(row.id_cliente, row.id_local) for row in authorized_locations(db, user, "resumen")} == {
        ("cliente-a", 101), ("cliente-b", 102),
    }
    assert [(row.id_cliente, row.id_local) for row in authorized_locations(db, user, "maquinas")] == [
        ("cliente-a", 101),
    ]
    assert {row.id_cliente for row in visible_clients(db, user)} == {"cliente-a", "cliente-b"}
    assert view_scope_client_ids(db, user, "resumen") == {world["client_a"].id, world["client_b"].id}
    assert view_scope_client_ids(db, user, "maquinas") == {world["client_a"].id}
    assert view_scope_location_ids(db, user, "resumen") == {world["local_a"].id_local, world["local_b"].id_local}
    assert view_scope_location_ids(db, user, "maquinas") == {world["local_a"].id_local}
    assert require_access(db, user, world["client_b"].id, 102, "resumen").permitido is True
    with pytest.raises(HTTPException) as denied:
        require_access(db, user, world["client_a"].id, 102, "resumen")
    assert denied.value.status_code == 403
    with pytest.raises(HTTPException) as denied_export:
        require_access(db, user, world["client_a"].id, 101, "resumen", export=True)
    assert denied_export.value.status_code == 403
    assert require_access(db, user, world["client_b"].id, 102, "resumen", export=True).permitido is True


def test_inactive_rows_and_unassigned_customer_fail_closed(db):
    world = make_world(db)
    user = world["user"]
    assert [row.id_local for row in authorized_locations(db, user, "resumen", world["client_b"].id)] == [102]
    world["partial"].eliminado = True
    db.flush()
    assert [row.id_local for row in authorized_locations(db, user, "resumen")] == [101]
    world["partial"].eliminado = False
    world["local_b"].eliminado = True
    db.flush()
    assert [row.id_local for row in authorized_locations(db, user, "resumen")] == [101]
    world["local_b"].eliminado = False
    world["resumen"].eliminado = True
    db.flush()
    assert authorized_locations(db, user, "resumen") == []
    world["resumen"].eliminado = False
    world["client_b"].eliminado = True
    db.flush()
    assert [row.id_local for row in authorized_locations(db, user, "resumen")] == [101]
    world["client_b"].eliminado = False
    grant = db.get(AccesoVista, "grant-b-summary")
    grant.eliminado = True
    db.flush()
    assert [row.id_local for row in authorized_locations(db, user, "resumen")] == [101]

    unassigned = add_account(db, role=world["client_role"], user_id="unassigned-user", username="unassigned")
    db.flush()
    assert authorized_locations(db, unassigned, "resumen") == []
    assert visible_clients(db, unassigned) == []


def test_inactive_account_or_role_has_no_scope_or_admin_access(db):
    world = make_world(db)
    user = world["user"]
    world["client_role"].eliminado = True
    db.flush()
    assert authorized_locations(db, user, "resumen") == []
    with pytest.raises(HTTPException) as denied:
        require_admin(db, user)
    assert denied.value.status_code == 403
    world["client_role"].eliminado = False
    db.get(Usuario, user.id_usuario).estado = "bloqueado"
    db.flush()
    assert visible_clients(db, user) == []
    assert authorized_locations(db, user, "resumen") == []


def test_global_admin_sees_active_clients_and_requires_active_identity(db):
    world = make_world(db)
    assert {row.id_local for row in authorized_locations(db, world["admin"], "maquinas")} == {
        101, 102,
    }
    require_admin(db, world["admin"])
    db.get(Usuario, world["admin"].id_usuario).estado = "inactivo"
    db.flush()
    assert authorized_locations(db, world["admin"], "resumen") == []
    with pytest.raises(HTTPException):
        require_admin(db, world["admin"])


def test_tokens_are_stored_as_digests():
    assert token_digest("opaque-token") != "opaque-token"
    assert token_digest("opaque-token") == token_digest("opaque-token")
