from src.schemas.clientes.cliente import GuardarCliente
from src.models.clientes import Cliente


def test_cliente_accepts_external_id_and_contact_details():
    data = GuardarCliente(id=12, id_cliente='EXT-12', numero_documento='123',
                          razon_social='Cliente', direccion='Av. Principal',
                          correo_contacto='contacto@example.com')
    row = Cliente(**data.model_dump())
    assert row.id == 12
    assert row.id_cliente == 'EXT-12'
    assert row.direccion == 'Av. Principal'
    assert row.correo_contacto == 'contacto@example.com'
