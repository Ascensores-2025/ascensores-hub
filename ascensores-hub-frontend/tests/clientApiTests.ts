import { test } from 'node:test';
import { strict as assert } from 'node:assert';
import {
  clientFromApi,
  clientPagePath,
  clientOptionLabel,
  clientFieldValue,
  clientSelectOptions,
  clientStatusLabel,
} from '../src/api/clientContracts';
import { portalRepository } from '../src/api/portalRepository';

test('estado y eliminado son independientes al interpretar un cliente', () => {
  const base = { id: 1, razon_social: 'Empresa', numero_documento: '123', eliminado: false };
  assert.equal(clientFromApi({ ...base, estado: 'INACTIVO' }).activo, false);
  assert.equal(clientFromApi({ ...base, estado: 'ACTIVO' }).activo, true);
  assert.equal(clientFromApi({ ...base, estado: null }).activo, false);
});

test('conserva los datos de contacto, ubicación, contrato y código externo sin sustituir nulos', () => {
  const client = clientFromApi({
    id: 12,
    id_cliente: 'EXT-12',
    razon_social: 'Empresa real',
    numero_documento: '20123456789',
    eliminado: false,
    estado: null,
    direccion: ' Av. Principal 123 ',
    distrito: 'Miraflores',
    provincia: 'Lima',
    departamento: 'Lima',
    tipo_contrato: 'Integral',
    contacto: ' Ana Pérez ',
    correo_contacto: null,
    telefono_contacto: ' 987654321 ',
    edificio: null,
    vendedor: null,
  });
  assert.equal(client.codigoCliente, 'EXT-12');
  assert.equal(client.direccion, 'Av. Principal 123');
  assert.equal(client.distrito, 'Miraflores');
  assert.equal(client.provincia, 'Lima');
  assert.equal(client.departamento, 'Lima');
  assert.equal(client.tipoContrato, 'Integral');
  assert.equal(client.contacto, 'Ana Pérez');
  assert.equal(client.telefonoContacto, '987654321');
  assert.equal(client.correoContacto, null);
  assert.equal(client.edificio, null);
  assert.equal(client.estado, null);
  assert.equal(clientStatusLabel(client), 'Sin estado');
  assert.equal(clientFieldValue(null), 'No registrado');
  assert.equal(clientFieldValue('   '), 'No registrado');
  assert.equal(clientOptionLabel(client), 'Empresa real · RUC 20123456789');
  assert.equal(clientOptionLabel({ ...client, ruc: '' }), 'Empresa real · RUC no registrado');
  assert.deepEqual(clientSelectOptions([client, { ...client, id: '13', activo: true }]), [
    { value: '13', label: 'Empresa real · RUC 20123456789' },
  ]);
  assert.deepEqual(clientSelectOptions([]), []);
});

test('la búsqueda y las opciones usan endpoints separados con parámetros codificados', () => {
  assert.equal(clientPagePath({ limit: 10, offset: 20 }), '/clients/page?limit=10&offset=20');
  assert.equal(
    clientPagePath({ limit: 10, offset: 0, query: 'A&B' }),
    '/clients/search?limit=10&offset=0&q=A%26B',
  );
  assert.equal(
    clientPagePath({ limit: 20, offset: 0, activeOnly: true }),
    '/clients/options?limit=20&offset=0',
  );
});

test('clientes consulta el backend y envía estado sin modificar eliminado', async (context) => {
  const client = {
    id: 77,
    razon_social: 'Cliente del servidor',
    numero_documento: '123',
    eliminado: false,
    estado: 'ACTIVO',
  };
  const calls: { url: string; options?: RequestInit }[] = [];
  context.mock.method(globalThis, 'fetch', async (input: string, options?: RequestInit) => {
    calls.push({ url: String(input), options });
    return new Response(
      JSON.stringify(
        options?.method === 'PATCH'
          ? { ...client, estado: JSON.parse(String(options.body)).estado }
          : { items: [client], total: 31, offset: 20, limit: 10 },
      ),
    );
  });
  const page = await portalRepository.paginarClientes({ offset: 20, limit: 10 });
  assert.equal(calls[0]?.url, '/api/v1/clients/page?limit=10&offset=20');
  assert.equal(page.total, 31);
  assert.equal(page.items[0]?.nombre, 'Cliente del servidor');
  const saved = await portalRepository.guardarCliente({ ...page.items[0]!, activo: false });
  assert.deepEqual(JSON.parse(String(calls[1]?.options?.body)), { estado: 'INACTIVO' });
  assert.equal(saved.activo, false);
  const activated = await portalRepository.guardarCliente({ ...saved, activo: true });
  assert.deepEqual(JSON.parse(String(calls[2]?.options?.body)), { estado: 'ACTIVO' });
  assert.equal(activated.estado, 'ACTIVO');
  assert.equal(activated.activo, true);
  context.mock.method(globalThis, 'fetch', async () => new Response('', { status: 503 }));
  await assert.rejects(portalRepository.paginarClientes({ offset: 0, limit: 10 }), /503/);
});

test('las sedes se buscan por el código de texto del cliente y excluyen otros clientes y eliminados', async (context) => {
  context.mock.method(globalThis, 'fetch', async (input: string) => {
    assert.equal(String(input), '/api/v1/locals?client_id=C20100047218');
    return new Response(
      JSON.stringify([
        { id_local: 1, id_cliente: 'C20100047218', nombre: 'SEDE CHORRILLOS', eliminado: false },
        { id_local: 2, id_cliente: 'C20100047218', nombre: 'SEDE LA MOLINA', eliminado: false },
        { id_local: 3, id_cliente: 'OTRO', nombre: 'Otro cliente', eliminado: false },
        { id_local: 4, id_cliente: 'C20100047218', nombre: 'Sede eliminada', eliminado: true },
      ]),
    );
  });
  assert.deepEqual(await portalRepository.listarSedesCliente('C20100047218'), [
    'SEDE CHORRILLOS',
    'SEDE LA MOLINA',
  ]);
});
