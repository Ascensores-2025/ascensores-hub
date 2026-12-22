import { test } from 'node:test';
import { strict as assert } from 'node:assert';
import { portalRepository } from '../src/api/portalRepository';

test('los usuarios se vinculan al cliente por sus asignaciones y conservan sus accesos', async (context) => {
  const responses: Record<string, unknown> = {
    '/users': [
      {
        id_usuario: 'ana',
        id_rol: 2,
        nombre_completo: 'Ana PÃ©rez',
        nombre_usuario: 'ana',
        estado: 'activo',
        eliminado: false,
      },
      {
        id_usuario: 'old',
        id_rol: 2,
        nombre_completo: 'Anterior',
        nombre_usuario: 'old',
        estado: 'activo',
        eliminado: true,
      },
    ],
    '/user-clients': [
      {
        id_usuario_cliente: 'a1',
        id_usuario: 'ana',
        id_cliente: 12,
        tipo_acceso: 'parcial',
        eliminado: false,
      },
      {
        id_usuario_cliente: 'a2',
        id_usuario: 'ana',
        id_cliente: 13,
        tipo_acceso: 'completo',
        eliminado: false,
      },
      {
        id_usuario_cliente: 'a3',
        id_usuario: 'ana',
        id_cliente: 14,
        tipo_acceso: 'parcial',
        eliminado: true,
      },
      {
        id_usuario_cliente: 'a4',
        id_usuario: 'old',
        id_cliente: 12,
        tipo_acceso: 'parcial',
        eliminado: false,
      },
    ],
    '/clients': [
      { id: 12, id_cliente: 'C20100047218' },
      { id: 13, id_cliente: 'OTRO' },
    ],
    '/roles': [{ id_rol: 2, codigo: 'cliente', eliminado: false }],
    '/locals': [
      { id_local: 1, id_cliente: 'C20100047218', nombre: 'SEDE CHORRILLOS', eliminado: false },
      { id_local: 2, id_cliente: 'OTRO', nombre: 'Otra sede', eliminado: false },
      { id_local: 3, id_cliente: 'OTRO', nombre: 'Sede eliminada', eliminado: true },
    ],
    '/view-accesses': [
      { id_usuario_cliente: 'a1', id_local: 1, id_vista: 1, eliminado: false },
      { id_usuario_cliente: 'a1', id_local: 1, id_vista: 2, eliminado: true },
      { id_usuario_cliente: 'a1', id_local: 2, id_vista: 1, eliminado: false },
    ],
    '/views': [
      { id_vista: 1, codigo: 'maquinas', eliminado: false },
      { id_vista: 2, codigo: 'emergencias', eliminado: false },
      { id_vista: 3, codigo: 'resumen', eliminado: false },
    ],
  };
  context.mock.method(globalThis, 'fetch', async (input: string) => {
    const path = new URL(input, 'https://portal.example').pathname.replace('/api/v1', '');
    assert.ok(path in responses, `PeticiÃ³n inesperada: ${path}`);
    return new Response(JSON.stringify(responses[path]));
  });
  const users = await portalRepository.listarUsuarios();
  assert.equal(users.length, 2);
  const bcp = users.find((user) => user.idCliente === '12');
  assert.equal(bcp?.id, 'ana');
  assert.equal(bcp?.nombre, 'Ana PÃ©rez');
  assert.equal(bcp?.activo, true);
  assert.deepEqual(bcp?.locaciones, ['SEDE CHORRILLOS']);
  assert.deepEqual(bcp?.vistasPorLocacion, { 'SEDE CHORRILLOS': ['maquinas'] });
  const other = users.find((user) => user.idCliente === '13');
  assert.deepEqual(other?.locaciones, ['Otra sede']);
  assert.deepEqual(other?.vistasPorLocacion, { 'Otra sede': ['maquinas', 'emergencias', 'resumen'] });
});
