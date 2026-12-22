from types import SimpleNamespace
from unittest.mock import Mock

import pytest

from src.errors import AppError
from src.schemas.identidad_acceso.usuario import ActualizarUsuarioCliente, GuardarUsuario
from src.services import usuario_service


@pytest.mark.parametrize('current,requested', [('cliente', 'superadmin'), ('superadmin', 'cliente'),
                                               ('superadmin', 'superadmin'), ('cliente', 'custom')])
@pytest.mark.parametrize('client_editor', [False, True])
def test_web_user_mutations_reject_roles_outside_client_roles(monkeypatch, current, requested, client_editor):
    db = Mock()
    account = SimpleNamespace(id_usuario='target', id_rol=1, estado='activo', eliminado=False,
                              emisor_identidad='local', contrasena_hash='internal')
    roles = {1: SimpleNamespace(codigo=current, eliminado=False),
             2: SimpleNamespace(codigo=requested, eliminado=False)}
    monkeypatch.setattr(usuario_service.usuario_repository, 'lock_user', lambda *args: account)
    monkeypatch.setattr(usuario_service.usuario_repository, 'lock_role', lambda _, role_id: roles[role_id])
    monkeypatch.setattr(usuario_service.usuario_repository, 'get_role', lambda _, role_id: roles[role_id])
    monkeypatch.setattr(usuario_service.acceso_repository, 'lock_user_assignments', lambda *args: [])
    monkeypatch.setattr(usuario_service, 'revoke_sessions', Mock())
    data = dict(id_usuario='target', id_rol=2, nombre_usuario='target', nombre_completo='Target')
    if client_editor:
        payload = ActualizarUsuarioCliente(**data, id_cliente=10, accesos=[{'id_local': 1, 'id_vistas': [1]}])
        update = usuario_service.update_client_user
    else:
        payload = GuardarUsuario(**data)
        update = usuario_service.save_user

    with pytest.raises(AppError) as error:
        update.__wrapped__(db, SimpleNamespace(id_usuario='actor'), payload)
    expected = 'SUPERADMIN_SERVER_ONLY' if 'superadmin' in (current, requested) else 'ROLE_ENDPOINT_INVALID'
    assert error.value.error_code == expected
    assert account.id_rol == 1
    db.flush.assert_not_called()


def test_no_web_superadmin_creation_contract():
    from src.main import app

    schema = app.openapi()
    assert '/api/v1/users/superadmins' not in schema['paths']
    assert 'CrearSuperadmin' not in schema['components']['schemas']


def test_public_user_model_excludes_identity_provider_and_audit_internals():
    from src.schemas.identidad_acceso.usuario import Usuario

    assert set(Usuario.model_fields) == {'id_usuario', 'id_rol', 'nombre_usuario', 'nombre_completo',
                                         'correo', 'estado', 'eliminado'}


def test_internal_superadmin_change_audits_revokes_and_keeps_last_active(db):
    from datetime import UTC, datetime, timedelta

    from sqlalchemy import select

    from scripts.bootstrap_admin import bootstrap
    from scripts.manage_superadmins import change_superadmin_role
    from src.models.auditoria import AuditLogs
    from src.models.identidad_acceso import Rol, Sesion, Usuario

    first = bootstrap(db, 'first-admin', 'integration-admin-password')
    customer_role = db.scalar(select(Rol).where(Rol.codigo == 'cliente'))
    second = Usuario(id_rol=customer_role.id_rol, emisor_identidad='local', sujeto_identidad='second',
                     nombre_usuario='second', nombre_completo='Second User', estado='activo',
                     contrasena_hash=first.contrasena_hash)
    db.add(second)
    db.flush()

    with pytest.raises(ValueError, match='última cuenta'):
        change_superadmin_role(db, first.nombre_usuario, 'revoke')

    now = datetime.now(UTC)
    session = Sesion(id_usuario=second.id_usuario, huella_token_sesion='0' * 64,
                     fecha_inicio=now, fecha_ultima_actividad=now, fecha_expiracion=now + timedelta(hours=1))
    db.add(session)
    db.flush()
    change_superadmin_role(db, second.nombre_usuario, 'grant')
    assert second.id_rol == first.id_rol
    assert session.fecha_revocacion is not None
    change_superadmin_role(db, first.nombre_usuario, 'revoke')
    assert first.id_rol == customer_role.id_rol and first.estado == 'bloqueado'
    changes = {event.accion: event.detalle for event in db.scalars(select(AuditLogs))}
    assert changes['administracion.superadmin.crear']['antes'] is None
    assert changes['administracion.superadmin.conceder']['antes']['id_rol'] == customer_role.id_rol
    assert changes['administracion.superadmin.conceder']['despues']['id_rol'] != customer_role.id_rol
    assert changes['administracion.superadmin.retirar']['antes']['id_rol'] != customer_role.id_rol
    assert changes['administracion.superadmin.retirar']['despues']['id_rol'] == customer_role.id_rol


def test_concurrent_internal_revocations_keep_one_active_superadmin(engine):
    from concurrent.futures import ThreadPoolExecutor
    from threading import Barrier

    from sqlalchemy import select
    from sqlalchemy.orm import Session

    from scripts.bootstrap_admin import bootstrap
    from scripts.manage_superadmins import change_superadmin_role
    from src.models.identidad_acceso import Usuario

    accounts = ['first-admin', 'second-admin']
    with Session(engine) as db, db.begin():
        for name in accounts:
            role_id = bootstrap(db, name, 'integration-admin-password').id_rol

    begin_revocation = Barrier(2, timeout=5)

    def revoke(name):
        try:
            with Session(engine) as db, db.begin():
                begin_revocation.wait()
                change_superadmin_role(db, name, 'revoke')
        except ValueError as error:
            assert 'última cuenta' in str(error)
            return 'protected'
        return 'revoked'

    with ThreadPoolExecutor(max_workers=2) as workers:
        assert sorted(workers.map(revoke, accounts)) == ['protected', 'revoked']

    with Session(engine) as db:
        assert len(list(db.scalars(select(Usuario).where(Usuario.id_rol == role_id,
                                                        Usuario.estado == 'activo')))) == 1
