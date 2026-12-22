import pytest
from pwdlib import PasswordHash
from sqlalchemy import select

from scripts.bootstrap_admin import bootstrap
from src.models.security import Rol, Usuario, Vista


def test_blank_bootstrap_password_prompts_before_connecting(monkeypatch):
    from scripts import bootstrap_admin
    from src.config import database
    monkeypatch.setenv("BOOTSTRAP_PASSWORD", "")
    monkeypatch.setattr("sys.argv", ["bootstrap_admin", "--username", "admin"])

    def prompt(*args):
        raise RuntimeError("password prompt reached")

    def unexpected_connection():
        pytest.fail("Must request a password before connecting")

    monkeypatch.setattr(bootstrap_admin.getpass, "getpass", prompt)
    monkeypatch.setattr(database, "session_scope", unexpected_connection)
    with pytest.raises(RuntimeError, match="password prompt reached"):
        bootstrap_admin.main()


def test_bootstrap_creates_local_admin_and_catalogs(db):
    password = "correct-horse-battery-staple"
    user = bootstrap(db, "  ROOT  ", password, "  Portal Admin ")
    db.flush()

    assert user.nombre_usuario == "root"
    assert user.nombre_completo == "Portal Admin"
    assert user.emisor_identidad == "local"
    assert user.sujeto_identidad == user.id_usuario
    assert user.estado == "activo"
    assert user.eliminado is False
    assert PasswordHash.recommended().verify(password, user.contrasena_hash)
    assert user.correo is None
    assert user.id_rol == db.scalar(select(Rol.id_rol).where(Rol.codigo == "superadmin"))
    assert {row.codigo for row in db.scalars(select(Vista))} == {
        "resumen", "maquinas", "emergencias", "preventivos", "correctivos",
    }


def test_bootstrap_is_idempotent_without_resetting_credentials_or_profile(db):
    first = bootstrap(db, "root", "correct-horse-battery-staple", "Original")
    db.flush()
    original_hash = first.contrasena_hash
    original_id = first.id_usuario

    second = bootstrap(db, " ROOT ", "a-different-password-value", "Replacement")

    assert second.id_usuario == original_id
    assert second.nombre_completo == "Original"
    assert second.contrasena_hash == original_hash
    assert not PasswordHash.recommended().verify("a-different-password-value", second.contrasena_hash)


def test_bootstrap_refuses_to_promote_existing_customer(db):
    bootstrap(db, "seed-admin", "correct-horse-battery-staple")
    db.flush()
    customer_role = db.scalar(select(Rol).where(Rol.codigo == "cliente"))
    customer = Usuario(
        id_rol=customer_role.id_rol,
        emisor_identidad="local",
        sujeto_identidad="customer-subject",
        nombre_usuario="customer",
        nombre_completo="Customer",
        correo="customer@example.invalid",
        estado="activo",
        contrasena_hash="existing-hash",
    )
    db.add(customer)
    db.flush()

    with pytest.raises(ValueError, match="no es administradora"):
        bootstrap(db, "CUSTOMER", "correct-horse-battery-staple")

    assert db.get(Usuario, customer.id_usuario).id_rol == customer_role.id_rol


def test_bootstrap_accepts_existing_catalog_ids_without_reactivating_catalogs(db):
    admin_role = Rol(id_rol=100, codigo="superadmin", nombre="Portal Admin", eliminado=False)
    client_role = Rol(id_rol=101, codigo="cliente", nombre="Tenant", eliminado=True)
    views = [
        Vista(id_vista=identifier, codigo=code, nombre=code.title(), eliminado=(code == "maquinas"))
        for identifier, code in enumerate(("resumen", "maquinas", "emergencias", "preventivos", "correctivos"), 100)
    ]
    db.add_all([admin_role, client_role, *views])
    db.flush()

    user = bootstrap(db, "root", "correct-horse-battery-staple")

    assert user.id_rol == admin_role.id_rol
    assert db.scalar(select(Rol).where(Rol.codigo == "cliente")).eliminado is True
    assert db.scalar(select(Vista).where(Vista.codigo == "maquinas")).eliminado is True
    assert db.scalar(select(Rol).where(Rol.codigo == "superadmin")).eliminado is False


def test_bootstrap_refuses_deleted_existing_admin(db):
    bootstrap(db, "root", "correct-horse-battery-staple")
    db.flush()
    user = db.scalar(select(Usuario).where(Usuario.nombre_usuario == "root"))
    user.eliminado = True
    from datetime import UTC, datetime
    user.fecha_eliminacion = datetime.now(UTC)

    with pytest.raises(ValueError, match="cuenta administradora existente"):
        bootstrap(db, "root", "correct-horse-battery-staple")


def test_bootstrap_does_not_reactivate_deleted_admin_role(db):
    role = Rol(codigo="superadmin", nombre="Administrador", eliminado=True)
    db.add(role)
    db.flush()

    with pytest.raises(ValueError, match="rol administrador"):
        bootstrap(db, "root", "correct-horse-battery-staple")
    assert db.get(Rol, role.id_rol).eliminado is True


@pytest.mark.parametrize("password", ["short", "x" * 129])
def test_bootstrap_rejects_password_outside_length_range(db, password):
    with pytest.raises(ValueError, match="12 y 128"):
        bootstrap(db, "root", password)
