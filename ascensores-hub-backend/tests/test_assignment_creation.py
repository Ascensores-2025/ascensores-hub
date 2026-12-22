import pytest
from pydantic import ValidationError
from src.main import app
from tests.portal_http import cookie_header


def test_create_assignment_contract_does_not_accept_identifier():
    from src.schemas.identidad_acceso.usuario_cliente import CrearUsuarioCliente
    body = dict(id_usuario='user', id_cliente=123, tipo_acceso='parcial')
    assert CrearUsuarioCliente(**body).id_cliente == 123
    with pytest.raises(ValidationError):
        CrearUsuarioCliente(**body, id_usuario_cliente='caller-id')
    operation = app.openapi()['paths']['/api/v1/user-clients']['post']
    assert '201' in operation['responses']


def test_assignment_post_generates_id_and_rejects_duplicates(portal, engine):
    from sqlalchemy import select
    from sqlalchemy.orm import Session
    from src.models.security import Cliente, Rol, Usuario
    client, password = portal
    login = client.post('/api/v1/auth/login', json={'nombre_usuario': 'admin@test.local', 'contrasena': password})
    assert login.status_code == 200, login.text
    headers = cookie_header(login)
    with Session(engine, expire_on_commit=False) as db:
        role = db.scalar(select(Rol).where(Rol.codigo == 'cliente'))
        owner = Cliente(id_cliente='123', numero_documento='123', razon_social='Cliente', estado='ACTIVO')
        db.add_all([owner,
                    Usuario(id_usuario='customer', id_rol=role.id_rol, nombre_usuario='customer',
                            nombre_completo='Customer', emisor_identidad='local', sujeto_identidad='customer',
                            estado='activo', contrasena_hash='hash')])
        db.commit()
    body = {'id_usuario': 'customer', 'id_cliente': owner.id, 'tipo_acceso': 'parcial'}
    result = client.post('/api/v1/user-clients', headers=headers, json=body)
    assert result.status_code == 201, result.text
    assert result.json()['id_usuario_cliente']
    assert client.post('/api/v1/user-clients', headers=headers, json=body).status_code == 409
    assert client.put('/api/v1/user-clients/not-created', headers=headers,
                      json={**body, 'id_usuario_cliente': 'not-created'}).status_code == 404
