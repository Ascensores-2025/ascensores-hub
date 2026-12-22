import pytest
from sqlalchemy import Integer
from src.models.security import Cliente, Local, Rol, Vista, Usuario, UsuarioCliente, AccesoVista
from src.main import app


def test_integer_identifiers_and_generated_catalog_ids():
    for model, name in ((Cliente, 'id'), (Local, 'id_local'), (Rol, 'id_rol'), (Vista, 'id_vista'), (Usuario, 'id_rol'), (UsuarioCliente, 'id_cliente'), (AccesoVista, 'id_local'), (AccesoVista, 'id_vista')):
        assert isinstance(model.__table__.c[name].type, Integer)
    assert Cliente.__table__.c.id.autoincrement is True
    for model, name in ((Local, 'id_local'), (Rol, 'id_rol'), (Vista, 'id_vista')):
        assert model.__table__.c[name].autoincrement is True
    assert 'post' in app.openapi()['paths']['/api/v1/locals']


def test_database_generates_catalog_and_local_ids_but_requires_client_id(db):
    from sqlalchemy.exc import IntegrityError
    from scripts.bootstrap_admin import _seed_catalogs

    _seed_catalogs(db)
    db.flush()
    role = db.query(Rol).first()
    view = db.query(Vista).first()
    assert isinstance(role.id_rol, int) and isinstance(view.id_vista, int)
    client = Cliente(id_cliente='135', numero_documento='test-id', razon_social='Test')
    db.add(client)
    db.flush()
    local = Local(id_cliente=client.id_cliente, nombre='Test', tipo_local='sede')
    db.add(local)
    db.flush()
    assert isinstance(local.id_local, int)
    assert isinstance(client.id, int)
    db.add(Cliente(numero_documento='missing-id', razon_social='Missing ID'))
    with pytest.raises(IntegrityError):
        db.flush()
