from src.main import app
from src.schemas.identidad_acceso import Rol
from src.models.security import Rol as RolModel
from sqlalchemy import CheckConstraint
from tests.portal_http import cookie_header


def test_roles_are_read_only_and_accept_other_codes():
    paths = app.openapi()['paths']
    assert '/api/v1/roles/{role_id}' not in paths
    assert 'get' in paths['/api/v1/roles']
    assert '/api/v1/views/{view_id}' not in paths
    assert 'get' in paths['/api/v1/views']
    assert not any(isinstance(c, CheckConstraint) and 'codigo IN' in str(c.sqltext) for c in RolModel.__table__.constraints)
    assert 'enum' not in Rol.model_json_schema()['properties']['codigo']


def test_role_catalog_only_lists_active_client_roles(portal, engine):
    from sqlalchemy.orm import Session
    client, password = portal
    login = client.post("/api/v1/auth/login", json={"nombre_usuario": "admin@test.local", "contrasena": password})
    assert login.status_code == 200, login.text
    headers = cookie_header(login)
    with Session(engine) as db:
        db.add_all([RolModel(codigo='otro', nombre='Otro'),
                    RolModel(codigo='inactivo', nombre='Inactivo', eliminado=True)])
        db.commit()
    response = client.get('/api/v1/roles', headers=headers)
    assert response.status_code == 200
    codes = {role['codigo'] for role in response.json()}
    assert codes == {'admin', 'cliente'}
