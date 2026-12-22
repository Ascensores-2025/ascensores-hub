from types import SimpleNamespace

from tests.portal_http import portal_client
from sqlalchemy import String

from src.controllers.dependencies import get_user
from src.config.database import get_connection
from src.main import app
from src.models.clientes import Local
from src.services import cliente_service, acceso_service


def test_local_endpoint_accepts_and_returns_text_client_code(monkeypatch):
    statements = []

    class ReadDatabase:
        def scalars(self, statement):
            statements.append(statement)
            return [SimpleNamespace(id_local=1, id_cliente='C20100047218',
                                    nombre='SEDE CHORRILLOS', tipo_local='sede', eliminado=False)]

    app.dependency_overrides[get_user] = lambda: SimpleNamespace(codigo_rol='superadmin')
    app.dependency_overrides[get_connection] = lambda: ReadDatabase()
    monkeypatch.setattr(cliente_service, 'require_admin', lambda db, user: None)
    try:
        with portal_client(app) as client:
            response = client.get('/api/v1/locals', params={'client_id': 'C20100047218'})
        assert response.status_code == 200, response.text
        assert response.json()[0]['id_cliente'] == 'C20100047218'
        assert statements[0].compile().params == {'id_cliente_1': 'C20100047218'}
        assert isinstance(Local.__table__.c.id_cliente.type, String)
        assert next(iter(Local.__table__.c.id_cliente.foreign_keys)).target_fullname == 'cliente.id_cliente'
    finally:
        app.dependency_overrides.clear()


def test_client_lookup_locks_by_text_code():
    statements = []
    owner = SimpleNamespace(id=1552, id_cliente='C20100047218', eliminado=False)
    class ReadDatabase:
        def scalar(self, statement):
            statements.append(statement)
            return owner
    result = cliente_service.cliente_repository.lock_client_by_code(ReadDatabase(), 'C20100047218')
    assert result is owner
    assert statements[0].compile().params == {'id_cliente_1': 'C20100047218'}
    assert 'FOR UPDATE' in str(statements[0])


def test_permissions_compare_local_code_with_client_code():
    payload = SimpleNamespace(id_usuario_cliente='a', id_local=1, id_vista=2, eliminado=True)
    assignment = SimpleNamespace(id_cliente=1552)
    owner = SimpleNamespace(id=1552, id_cliente='C20100047218')
    local = SimpleNamespace(id_cliente='C20100047218')
    acceso_service.validate_view_access(payload, None, assignment, None, None, owner, local, None)
