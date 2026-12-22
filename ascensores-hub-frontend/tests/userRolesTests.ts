import { test } from 'node:test';
import { strict as assert } from 'node:assert';
import { portalRepository } from '../src/api/portalRepository';

test('los roles de cliente vienen del endpoint y excluyen otros códigos y eliminados', async (context) => {
  const roles = [
    { id_rol: 42, codigo: 'admin', nombre: 'ADMINISTRADOR', eliminado: false },
    { id_rol: 73, codigo: 'cliente', nombre: 'RESPONSABLE DE SEDE', eliminado: false },
    { id_rol: 1, codigo: 'superadmin', nombre: 'SUPERADMIN', eliminado: false },
    { id_rol: 99, codigo: 'admin', nombre: 'Anterior', eliminado: true },
  ];
  context.mock.method(globalThis, 'fetch', async (input: string) => {
    assert.equal(String(input), '/api/v1/roles');
    return new Response(JSON.stringify(roles));
  });
  assert.deepEqual(await portalRepository.listarRolesCliente(), [
    { idRol: 42, codigo: 'admin', nombre: 'ADMINISTRADOR', eliminado: false },
    { idRol: 73, codigo: 'cliente', nombre: 'RESPONSABLE DE SEDE', eliminado: false },
  ]);
});
