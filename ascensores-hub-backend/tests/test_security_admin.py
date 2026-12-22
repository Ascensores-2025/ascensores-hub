from types import SimpleNamespace

import pytest
from fastapi import HTTPException
from sqlalchemy import select

from src.models.security import AccesoVista, AuditLogs, Cliente, Local, Rol, Sesion, Usuario, UsuarioCliente, Vista
from src.schemas.identidad_acceso import CrearUsuarioCliente, GuardarAccesoVista, GuardarRol, GuardarUsuario, GuardarUsuarioCliente
from src.schemas.clientes import GuardarCliente, GuardarLocal
from src.services import acceso_service, auditoria_service, cliente_service, usuario_service
from src.repositories import cliente_repository


def setup_scope(db):
    from datetime import UTC, datetime
    now = datetime.now(UTC)
    db.add_all([
        Rol(id_rol=11, codigo="superadmin", nombre="Administrador", eliminado=False),
        Rol(id_rol=12, codigo="cliente", nombre="Cliente", eliminado=False),
        Cliente(id=31, id_cliente="a", numero_documento="a", razon_social="A", estado="ACTIVO"),
        Cliente(id=32, id_cliente="b", numero_documento="b", razon_social="B", estado="ACTIVO"),
        Vista(id_vista=21, codigo="resumen", nombre="Resumen", eliminado=False),
    ])
    db.flush()
    db.add_all([
        Usuario(id_usuario="owner", id_rol=11, emisor_identidad="local", sujeto_identidad="owner", nombre_usuario="owner", nombre_completo="Owner", correo="owner@example.com", contrasena_hash="test-not-used-for-login", estado="activo", fecha_creacion=now, fecha_actualizacion=now),
        Usuario(id_usuario="customer", id_rol=12, emisor_identidad="local", sujeto_identidad="customer", nombre_usuario="customer", nombre_completo="Customer", correo="customer@example.com", contrasena_hash="test-not-used-for-login", estado="activo", fecha_creacion=now, fecha_actualizacion=now),
        Local(id_local=41, id_cliente="a", nombre="A", tipo_local="sede", eliminado=False),
        Local(id_local=42, id_cliente="b", nombre="B", tipo_local="sede", eliminado=False),
    ])
    db.flush()
    db.add(UsuarioCliente(id_usuario_cliente="assignment", id_usuario="customer", id_cliente=31, tipo_acceso="parcial", eliminado=False, permite_exportar=False, fecha_asignacion=now))
    db.commit()
    return SimpleNamespace(id_usuario="owner", id_sesion=None, nombre_usuario="owner", nombre_completo="Owner", codigo_rol="superadmin")


def test_cross_client_local_is_rejected(db):
    principal = setup_scope(db)
    payload = GuardarAccesoVista(id_acceso_vista="grant", id_usuario_cliente="assignment", id_local=42, id_vista=21)
    with pytest.raises(HTTPException) as error:
        acceso_service.save_view_access(db, principal, payload)
    assert error.value.status_code == 422
    assert db.scalar(select(AccesoVista)) is None


def test_complete_then_partial_never_restores_old_grants(db):
    principal = setup_scope(db)
    acceso_service.save_view_access(db, principal, GuardarAccesoVista(id_acceso_vista="grant", id_usuario_cliente="assignment", id_local=41, id_vista=21))
    for mode in ("completo", "parcial"):
        acceso_service.save_user_client(db, principal, GuardarUsuarioCliente(id_usuario_cliente="assignment", id_usuario="customer", id_cliente=31, tipo_acceso=mode))
    assert db.get(AccesoVista, "grant").eliminado is True
    assert db.get(AccesoVista, "grant").fecha_deshabilitacion is not None


def test_non_admin_cannot_mutate(db):
    setup_scope(db)
    principal = SimpleNamespace(id_usuario="customer", id_sesion=None, codigo_rol="cliente")
    with pytest.raises(HTTPException) as error:
        acceso_service.save_user_client(db, principal, GuardarUsuarioCliente(id_usuario_cliente="other", id_usuario="customer", id_cliente=32, tipo_acceso="completo"))
    assert error.value.status_code == 403
    assert db.get(UsuarioCliente, "other") is None


def test_audit_failure_rolls_back_data(db, monkeypatch):
    principal = setup_scope(db)

    def unavailable(*args, **kwargs):
        raise RuntimeError("Audit storage unavailable")

    monkeypatch.setattr(auditoria_service, "record_event", unavailable)
    with pytest.raises(RuntimeError):
        cliente_service.save_client(db, principal, GuardarCliente(id=33, id_cliente="new", numero_documento="new", razon_social="New"))
    assert db.get(Cliente, 33) is None


def test_blocking_user_revokes_sessions_and_preserves_identity(db):
    from datetime import UTC, datetime, timedelta
    principal = setup_scope(db)
    now = datetime.now(UTC)
    db.add(Sesion(id_sesion="session", id_usuario="customer", huella_token_sesion="fingerprint", fecha_inicio=now, fecha_ultima_actividad=now, fecha_expiracion=now + timedelta(hours=1)))
    db.commit()
    usuario_service.save_user(db, principal, GuardarUsuario(id_usuario="customer", id_rol=12, nombre_usuario="  CUSTOMER  ", nombre_completo="Customer", correo="customer@example.com", estado="bloqueado"))
    assert db.get(Sesion, "session").fecha_revocacion is not None
    assert db.get(Usuario, "customer").sujeto_identidad == "customer"
    assert db.get(Usuario, "customer").nombre_usuario == "customer"
    event = db.scalar(select(AuditLogs).where(AuditLogs.entidad == "usuario", AuditLogs.resultado == "permitido"))
    assert event.detalle == {
        "antes": {"id_usuario": "customer", "id_rol": 12, "estado": "activo", "eliminado": False},
        "despues": {"id_usuario": "customer", "id_rol": 12, "estado": "bloqueado", "eliminado": False},
    }


def test_user_payload_rejects_hash_and_identity():
    from pydantic import ValidationError
    with pytest.raises(ValidationError):
        GuardarUsuario(id_usuario="customer", id_rol=12, nombre_usuario="customer", nombre_completo="Customer", correo="customer@example.com", contrasena_hash="secret", sujeto_identidad="attacker")


@pytest.mark.parametrize("field", ["id_cliente", "numero_documento", "razon_social"])
def test_catalog_rejects_whitespace_only(field):
    from pydantic import ValidationError
    values = dict(id=32, id_cliente="id", numero_documento="doc", razon_social="Name")
    values[field] = "   "
    with pytest.raises(ValidationError):
        GuardarCliente(**values)


def test_grant_retirement_has_before_and_after_audit(db):
    principal = setup_scope(db)
    acceso_service.save_view_access(db, principal, GuardarAccesoVista(id_acceso_vista="grant", id_usuario_cliente="assignment", id_local=41, id_vista=21))
    acceso_service.save_user_client(db, principal, GuardarUsuarioCliente(id_usuario_cliente="assignment", id_usuario="customer", id_cliente=31, tipo_acceso="completo"))
    event = db.scalar(select(AuditLogs).where(AuditLogs.accion == "administracion.desactivar_acceso"))
    assert event.id_registro == "grant"
    assert event.detalle["antes"]["eliminado"] is False
    assert event.detalle["despues"]["eliminado"] is True
    assert event.detalle["despues"]["id_local"] == 41


def test_inactive_role_cannot_receive_active_assignment(db):
    principal = setup_scope(db)
    acceso_service.save_role(db, principal, GuardarRol(id_rol=12, codigo="cliente", nombre="Cliente", eliminado=True))
    with pytest.raises(HTTPException) as error:
        acceso_service.create_client_assignment(db, principal, CrearUsuarioCliente(id_usuario="customer", id_cliente=32, tipo_acceso="completo"))
    assert error.value.status_code == 422
    assert db.scalar(select(UsuarioCliente).where(UsuarioCliente.id_cliente == 32)) is None


def test_grant_refreshes_assignment_after_concurrent_change(db):
    from sqlalchemy.orm import Session
    principal = setup_scope(db)
    stale = db.get(UsuarioCliente, "assignment")
    assert stale.tipo_acceso == "parcial"
    with Session(db.bind, expire_on_commit=False) as other:
        acceso_service.save_user_client(other, principal, GuardarUsuarioCliente(id_usuario_cliente="assignment", id_usuario="customer", id_cliente=31, tipo_acceso="completo"))
    assert stale.tipo_acceso == "parcial"
    with pytest.raises(HTTPException) as error:
        acceso_service.save_view_access(db, principal, GuardarAccesoVista(id_acceso_vista="grant", id_usuario_cliente="assignment", id_local=41, id_vista=21))
    assert error.value.status_code == 422
    assert db.get(AccesoVista, "grant") is None


def test_client_deactivation_revokes_newly_assigned_user(db, monkeypatch):
    from concurrent.futures import ThreadPoolExecutor
    from datetime import UTC, datetime, timedelta
    from threading import Event
    from sqlalchemy.orm import Session

    principal = setup_scope(db)
    now = datetime.now(UTC)
    db.add(Usuario(id_usuario="new-customer", id_rol=12, emisor_identidad="local", sujeto_identidad="new-customer", nombre_usuario="new-customer", nombre_completo="New Customer", correo="new@example.com", contrasena_hash="test-not-used-for-login", estado="activo", fecha_creacion=now, fecha_actualizacion=now))
    db.flush()
    db.add(Sesion(id_sesion="new-session", id_usuario="new-customer", huella_token_sesion="new-fingerprint", fecha_inicio=now, fecha_ultima_actividad=now, fecha_expiracion=now + timedelta(hours=1)))
    db.commit()
    before_client_lock, assignment_committed = Event(), Event()
    original_locked = cliente_repository.lock_client

    def coordinated_lock(session, identifier):
        if session.info.get("deactivating"):
            before_client_lock.set()
            assert assignment_committed.wait(10)
        return original_locked(session, identifier)

    monkeypatch.setattr(cliente_repository, "lock_client", coordinated_lock)

    def deactivate():
        with Session(db.bind, expire_on_commit=False) as other:
            other.info["deactivating"] = True
            cliente_service.save_client(other, principal, GuardarCliente(id=31, id_cliente="a", numero_documento="a", razon_social="A", eliminado=True))

    with ThreadPoolExecutor(max_workers=1) as executor:
        future = executor.submit(deactivate)
        try:
            assert before_client_lock.wait(10)
            with Session(db.bind, expire_on_commit=False) as other:
                acceso_service.create_client_assignment(other, principal, CrearUsuarioCliente(id_usuario="new-customer", id_cliente=31, tipo_acceso="completo"))
        finally:
            assignment_committed.set()
        future.result(timeout=10)
    db.expire_all()
    assert db.get(Sesion, "new-session").fecha_revocacion is not None
    assert db.get(Sesion, "new-session").eliminado is True
    assert db.get(Sesion, "new-session").id_usuario_eliminacion == "owner"
    assert db.get(Cliente, 31).eliminado is True


@pytest.mark.parametrize("field", ["fecha_creacion", "fecha_actualizacion", "fecha_eliminacion", "id_usuario_creacion", "id_usuario_actualizacion", "id_usuario_eliminacion"])
def test_request_rejects_server_owned_audit_fields(field):
    from pydantic import ValidationError
    values = dict(id=32, id_cliente="id", numero_documento="doc", razon_social="Name")
    values[field] = "forged"
    with pytest.raises(ValidationError):
        GuardarCliente(**values)


def test_local_accepts_arbitrary_nonblank_type(db):
    principal = setup_scope(db)
    row = cliente_service.save_local(db, principal, GuardarLocal(id_local=41, id_cliente="a", nombre="Almacen", tipo_local="  centro logistico  "))
    assert row.tipo_local == "centro logistico"
    assert row.id_local == 41


def test_actor_auditing_on_creation_update_deletion_and_restore(db):
    from datetime import UTC, datetime
    from src.schemas.clientes import Cliente as ClienteResponse
    principal = setup_scope(db)
    row = cliente_service.save_client(db, principal, GuardarCliente(id=33, id_cliente="new", numero_documento="new", razon_social="New"))
    created = row.fecha_creacion
    assert row.id_usuario_creacion == "owner"
    assert row.id_usuario_actualizacion is None
    assert row.fecha_eliminacion is None
    now = datetime.now(UTC)
    db.add(Usuario(id_usuario="other-admin", id_rol=11, emisor_identidad="local", sujeto_identidad="other-admin", nombre_usuario="other-admin", nombre_completo="Other Admin", correo="other@example.com", contrasena_hash="test-not-used-for-login", estado="activo", fecha_creacion=now, fecha_actualizacion=now))
    db.commit()
    other = SimpleNamespace(id_usuario="other-admin", id_sesion=None, nombre_usuario="other-admin", nombre_completo="Other Admin", codigo_rol="superadmin")
    row = cliente_service.save_client(db, other, GuardarCliente(id=33, id_cliente="new", numero_documento="new", razon_social="Updated"))
    assert row.fecha_creacion == created
    assert row.id_usuario_creacion == "owner"
    assert row.id_usuario_actualizacion == "other-admin"
    row = cliente_service.save_client(db, other, GuardarCliente(id=33, id_cliente="new", numero_documento="new", razon_social="Updated", eliminado=True))
    deleted = row.fecha_eliminacion
    assert deleted is not None
    assert row.id_usuario_eliminacion == "other-admin"
    assert ClienteResponse.model_validate(row).eliminado is True
    row = cliente_service.save_client(db, principal, GuardarCliente(id=33, id_cliente="new", numero_documento="new", razon_social="Updated", eliminado=True))
    assert row.fecha_eliminacion == deleted
    assert row.id_usuario_eliminacion == "other-admin"
    row = cliente_service.save_client(db, principal, GuardarCliente(id=33, id_cliente="new", numero_documento="new", razon_social="Updated"))
    assert row.fecha_eliminacion is None
    assert row.id_usuario_eliminacion is None
    assert row.id_usuario_creacion == "owner"
    assert row.fecha_creacion == created
