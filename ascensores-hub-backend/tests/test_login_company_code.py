from types import SimpleNamespace
import pytest
from src.errors import AppError
from src.services import autenticacion_service as auth


@pytest.mark.parametrize('role', ['admin', 'cliente'])
def test_client_roles_require_matching_company_code(monkeypatch, role):
    account = SimpleNamespace(id_usuario='u', id_rol=1, contrasena_hash='hash', emisor_identidad='local', estado='activo', eliminado=False)
    monkeypatch.setattr(auth.identidad_repository, 'find_credentials', lambda *_: account)
    monkeypatch.setattr(auth.usuario_repository, 'get_role', lambda *_: SimpleNamespace(codigo=role, eliminado=False))
    monkeypatch.setattr(auth, 'verify_password', lambda *_: True)
    monkeypatch.setattr(auth, 'record_event', lambda *args, **kwargs: None)
    monkeypatch.setattr(auth.acceso_repository, 'has_client_assignment', lambda db, user, code: code == 'CLIENTE')
    monkeypatch.setattr(auth.sesion_service, 'start_session', lambda *_: 'ok')
    db = SimpleNamespace(commit=lambda: None)
    for code in ('', 'OTRO'):
        with pytest.raises(AppError):
            auth.login(db, SimpleNamespace(nombre_usuario='u', contrasena='x', codigo_cliente=code))
    assert auth.login(db, SimpleNamespace(nombre_usuario='u', contrasena='x', codigo_cliente='CLIENTE')) == 'ok'
