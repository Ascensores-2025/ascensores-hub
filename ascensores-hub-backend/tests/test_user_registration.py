import pytest
from pydantic import ValidationError
from src.main import app


def test_registration_contracts_and_access_routes():
    from src.schemas.identidad_acceso.usuario import CrearUsuarioCliente
    base = {'id_rol': 2, 'nombre_usuario': ' User ', 'nombre_completo': 'User', 'contrasena': 'secure-password-123'}
    client = CrearUsuarioCliente(**base, id_cliente=100, accesos=[{'id_local': 2, 'id_vistas': [1, 2]}])
    assert client.nombre_usuario == 'user'
    with pytest.raises(ValidationError):
        CrearUsuarioCliente(**base, id_usuario='forged', id_cliente=100,
                            accesos=[{'id_local': 2, 'id_vistas': [1, 2]}])
    paths = app.openapi()['paths']
    assert 'post' in paths['/api/v1/users/client']
    assert '/api/v1/users/superadmins' not in paths
    assert {'get', 'post'} <= paths['/api/v1/user-clients'].keys()
    assert 'put' in paths['/api/v1/user-clients/{assignment_id}']


def test_registration_rejects_duplicate_access_pairs():
    from src.schemas.identidad_acceso.usuario import CrearUsuarioCliente
    with pytest.raises(ValidationError):
        CrearUsuarioCliente(id_rol=2, nombre_usuario='user', nombre_completo='User',
            contrasena='secure-password-123', id_cliente=1,
            accesos=[{'id_local': 1, 'id_vistas': [1]}, {'id_local': 1, 'id_vistas': [1]}])


def test_registration_transaction_and_role_validation(portal, engine):
    from sqlalchemy import select
    from sqlalchemy.orm import Session
    from src.models.security import Cliente, Local, Rol, Usuario, UsuarioCliente, AccesoVista, Vista

    client, password = portal
    login = client.post('/api/v1/auth/login', json={'nombre_usuario': 'admin@test.local', 'contrasena': password})
    assert login.status_code == 200
    with Session(engine) as db:
        customer_role = db.scalar(select(Rol).where(Rol.codigo == 'cliente')).id_rol
        tenant_admin_role = db.scalar(select(Rol).where(Rol.codigo == 'admin')).id_rol
        superadmin_role = db.scalar(select(Rol).where(Rol.codigo == 'superadmin')).id_rol
        admin_id = db.scalar(select(Usuario.id_usuario).where(Usuario.nombre_usuario == 'admin@test.local'))
        view = db.scalar(select(Vista).where(Vista.codigo == 'maquinas')).id_vista
        customer = Cliente(id_cliente='101', numero_documento='101', razon_social='Cliente', estado='activo')
        other_customer = Cliente(id_cliente='102', numero_documento='102', razon_social='Otro', estado='activo')
        db.add_all([customer, other_customer])
        db.flush()
        local = Local(id_cliente=customer.id_cliente, nombre='Principal', tipo_local='sede')
        other = Local(id_cliente=other_customer.id_cliente, nombre='Otro', tipo_local='sede')
        db.add_all([local, other])
        db.commit()
        local_id, other_id, customer_id = local.id_local, other.id_local, customer.id

    base = {'id_rol': customer_role, 'nombre_usuario': 'new-user', 'nombre_completo': 'New User',
            'contrasena': 'secure-password-123', 'id_cliente': customer_id,
            'accesos': [{'id_local': local_id, 'id_vistas': [view]}]}
    denied = client.post('/api/v1/users/client',
                         json={**base, 'accesos': [{'id_local': other_id, 'id_vistas': [view]}]})
    assert denied.status_code == 422
    with Session(engine) as db:
        assert db.scalar(select(Usuario).where(Usuario.nombre_usuario == 'new-user')) is None
        assert db.scalar(select(UsuarioCliente)) is None
        assert db.scalar(select(AccesoVista)) is None
    assert client.post('/api/v1/users/client', json={**base, 'accesos': [{'id_local': other_id, 'id_vistas': []}]}).status_code == 422
    wrong_role = client.post('/api/v1/users/client', json={**base, 'id_rol': superadmin_role})
    assert wrong_role.status_code == 403
    created = client.post('/api/v1/users/client', json=base)
    assert created.status_code == 201, created.text
    assert set(created.json()) == {'id_usuario', 'id_rol', 'nombre_usuario', 'nombre_completo', 'correo',
                                   'estado', 'eliminado'}
    user_id = created.json()['id_usuario']
    users = client.get('/api/v1/users')
    assert users.status_code == 200
    assert {row['id_usuario'] for row in users.json()} == {user_id}
    with Session(engine) as db:
        assignment = db.scalar(select(UsuarioCliente).where(UsuarioCliente.id_usuario == user_id))
        assert assignment.id_cliente == customer_id and assignment.tipo_acceso == 'parcial'
        grant = db.scalar(select(AccesoVista).where(AccesoVista.id_usuario_cliente == assignment.id_usuario_cliente))
        assert (grant.id_local, grant.id_vista) == (local_id, view)
    assert client.post('/api/v1/users/superadmins', json=base).status_code in (404, 405)
    tenant_body = {'id_usuario': user_id, 'id_rol': tenant_admin_role, 'nombre_usuario': 'new-user',
                   'nombre_completo': 'New User'}
    assert client.put(f'/api/v1/users/{admin_id}', json={**tenant_body, 'id_usuario': admin_id}).status_code == 403
    assert client.put(f'/api/v1/users/{user_id}', json={**tenant_body, 'id_rol': superadmin_role}).status_code == 403

    from tests.portal_http import portal_client

    with portal_client(app) as customer_browser:
        credentials = {'nombre_usuario': 'new-user', 'contrasena': base['contrasena'], 'codigo_cliente': '101'}
        assert customer_browser.post('/api/v1/auth/login', json=credentials).status_code == 200
        assert customer_browser.put(f'/api/v1/users/{user_id}', json=tenant_body).status_code == 403
        updated = client.put(f'/api/v1/users/{user_id}', json=tenant_body)
        assert updated.status_code == 200 and updated.json()['id_rol'] == tenant_admin_role
        assert customer_browser.get('/api/v1/auth/session').status_code == 401
