import { test } from 'node:test';
import { strict as assert } from 'node:assert';
import { portalRepository, type UserEditorData } from '../src/api/portalRepository';
import type { UsuarioPortal } from '../src/types/modelosDominio';

test('crear y editar envían IDs de sedes y vistas en una petición', async (t) => {
  const calls: { url: string; options?: RequestInit }[] = [];
  t.mock.method(globalThis, 'fetch', async (input: string | URL | Request, options?: RequestInit) => { calls.push({ url: String(input), options }); return new Response('{}', { status: 200 }); });
  const editor: UserEditorData = { locales: [{ id_local: 10, nombre: 'Sede' }, { id_local: 11, nombre: 'Sede' }], vistas: [{ id_vista: 7, codigo: 'maquinas', nombre: 'Máquinas' }, { id_vista: 8, codigo: 'emergencias', nombre: 'Emergencias' }], accesos: [], usuario: null };
  const user: UsuarioPortal = { id: '', idRol: 2, nombre: 'Ana', apellido: 'Pérez', correo: 'a@b.com', nombreUsuario: 'ana', rol: 'Cliente', idCliente: '5', locaciones: ['10', '11'], activo: true, vistasPorLocacion: { '10': ['maquinas'], '11': ['emergencias'] } };
  await portalRepository.guardarUsuario(user, editor, 'LongPassword123!');
  assert.match(calls[0]!.url, /\/users\/client$/);
  assert.deepEqual(JSON.parse(String(calls[0]!.options!.body)).accesos, [{ id_local: 10, id_vistas: [7] }, { id_local: 11, id_vistas: [8] }]);
  await portalRepository.guardarUsuario({ ...user, id: 'user-1' }, editor);
  assert.match(calls[1]!.url, /\/clients\/5\/users\/user-1$/);
  assert.equal(calls[1]!.options!.method, 'PUT');
  assert.deepEqual(JSON.parse(String(calls[1]!.options!.body)).accesos, [{ id_local: 10, id_vistas: [7] }, { id_local: 11, id_vistas: [8] }]);
});
