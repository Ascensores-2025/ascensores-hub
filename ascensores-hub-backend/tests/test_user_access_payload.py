from pydantic import ValidationError
import pytest
from src.schemas.identidad_acceso.usuario import CrearUsuarioCliente, ActualizarUsuarioCliente


def test_client_access_payload_rejects_empty_and_duplicate_sites():
    base = dict(id_rol=2, nombre_usuario='test', nombre_completo='Test User', correo='a@example.com', id_cliente=1)
    for accesses in ([], [{'id_local': 1, 'id_vistas': []}], [{'id_local': 1, 'id_vistas': [1]}, {'id_local': 1, 'id_vistas': [2]}]):
        with pytest.raises(ValidationError):
            CrearUsuarioCliente(**base, contrasena='LongPassword123!', accesos=accesses)
        with pytest.raises(ValidationError):
            ActualizarUsuarioCliente(**base, id_usuario='test', accesos=accesses)
    payload = CrearUsuarioCliente(**base, contrasena='LongPassword123!', accesos=[{'id_local': 1, 'id_vistas': [1, 2]}])
    assert payload.accesos[0].id_vistas == [1, 2]


def test_editor_returns_active_and_unselected_views_without_database(monkeypatch):
    from types import SimpleNamespace as N
    from unittest.mock import MagicMock
    from src.services import usuario_service as service
    db = MagicMock()
    db.execute.return_value.all.return_value = [(10, 'Sede')]
    account = N(id_usuario='u', id_rol=2, nombre_completo='Ana Perez', nombre_usuario='ana', correo='a@b.com', estado='activo', eliminado=False)
    db.get.return_value = account
    assignment = N(fecha_deshabilitacion=None, tipo_acceso='parcial')
    monkeypatch.setattr(service, 'require_admin', lambda *args: None)
    monkeypatch.setattr(service.cliente_repository, 'get_client', lambda *args: N(id_cliente='client', eliminado=False, estado='activo'))
    monkeypatch.setattr(service.acceso_repository, 'active_assignment', lambda *args: assignment)
    monkeypatch.setattr(service.acceso_repository, 'list_views', lambda *args, **kwargs: [N(id_vista=1, codigo='emergencias', nombre='Emergencias'), N(id_vista=2, codigo='maquinas', nombre='Máquinas')])
    monkeypatch.setattr(service.acceso_repository, 'session_grants', lambda *args: [(N(id_local=10, id_vista=1, fecha_deshabilitacion=None), 'emergencias')])
    result = service.user_editor(db, N(), 5, 'u')
    assert [access.model_dump() for access in result.accesos] == [{'id_local': 10, 'id_vistas': [1]}]
    assert [view.id_vista for view in result.vistas] == [1, 2]


def test_update_reactivates_and_retires_views_without_database(monkeypatch):
    from types import SimpleNamespace as N
    from unittest.mock import MagicMock
    from datetime import UTC, datetime
    from src.services import usuario_service as service
    now = datetime.now(UTC)
    account = N(id_usuario='u', id_rol=3, estado='activo', eliminado=False, emisor_identidad='local', contrasena_hash='hash')
    role = N(codigo='cliente', eliminado=False)
    assignment = N(id_cliente=5, id_usuario_cliente='a', eliminado=False, fecha_deshabilitacion=None, tipo_acceso='parcial')
    old = N(id_acceso_vista='old', id_local=10, id_vista=1, eliminado=False, fecha_deshabilitacion=None, fecha_asignacion=now)
    restored = N(id_acceso_vista='restored', id_local=10, id_vista=2, eliminado=True, fecha_deshabilitacion=now, fecha_asignacion=now)
    db = MagicMock()
    db.scalars.return_value = [old, restored]
    monkeypatch.setattr(service.usuario_repository, 'lock_user', lambda *args: account)
    monkeypatch.setattr(service.usuario_repository, 'lock_role', lambda *args: role)
    monkeypatch.setattr(service.usuario_repository, 'get_role', lambda *args: role)
    monkeypatch.setattr(service.acceso_repository, 'lock_user_assignments', lambda *args: [assignment])
    monkeypatch.setattr(service.cliente_repository, 'lock_client', lambda *args: N(id=5, id_cliente='C', eliminado=False, estado='activo'))
    monkeypatch.setattr(service.cliente_repository, 'lock_local', lambda *args: N(id_cliente='C', eliminado=False))
    monkeypatch.setattr(service.acceso_repository, 'lock_view', lambda *args: N(codigo='maquinas', eliminado=False))
    monkeypatch.setattr(service, 'stamp', lambda *args: None)
    monkeypatch.setattr(service, 'audit_change', lambda *args: {})
    monkeypatch.setattr(service, 'record_event', lambda *args: None)
    revoked = []
    monkeypatch.setattr(service, 'revoke_sessions', lambda *args: revoked.append(args[1]))
    payload = ActualizarUsuarioCliente(id_usuario='u', id_rol=3, id_cliente=5, nombre_usuario='ana', nombre_completo='Ana', correo='a@b.com', accesos=[{'id_local': 10, 'id_vistas': [2]}])
    service.update_client_user.__wrapped__(db, N(id_usuario='actor'), payload)
    assert old.eliminado is True
    assert restored.eliminado is False and restored.fecha_deshabilitacion is None
    assert revoked == [['u']]

def test_user_editor_declares_response_schema():
    from src.main import app
    operation = app.openapi()['paths']['/api/v1/clients/{client_id}/user-editor']['get']
    schema = operation['responses']['200']['content']['application/json']['schema']
    assert schema.get('$ref', '').endswith('/EditorUsuarioCliente')


def test_client_users_declares_response_schema():
    from src.main import app
    operation = app.openapi()['paths']['/api/v1/clients/{client_id}/users']['get']
    schema = operation['responses']['200']['content']['application/json']['schema']
    assert schema['items']['$ref'].endswith('/UsuarioClienteResumen')

def test_user_editor_returns_typed_response(monkeypatch):
    from types import SimpleNamespace as N
    from src.services import usuario_service as service
    from src.schemas.identidad_acceso.usuario import EditorUsuarioCliente
    monkeypatch.setattr(service, 'require_admin', lambda *args: None)
    monkeypatch.setattr(service.cliente_repository, 'get_client', lambda *args: N(id_cliente='c', eliminado=False, estado='activo'))
    monkeypatch.setattr(service.usuario_repository, 'client_locations', lambda *args: [])
    monkeypatch.setattr(service.acceso_repository, 'list_views', lambda *args, **kwargs: [])
    assert isinstance(service.user_editor(object(), N(), 1), EditorUsuarioCliente)
