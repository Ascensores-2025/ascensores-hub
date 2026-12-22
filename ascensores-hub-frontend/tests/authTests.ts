import { test } from 'node:test';
import { strict as assert } from 'node:assert';
import { sessionFromApi } from '../src/api/sessionFromApi';

test('administrador de cliente conserva el ámbito de cliente', () => {
  const session = sessionFromApi({ nombre_completo: 'Admin cliente', puede_administrar_portal: false, id_cliente: 7 });
  assert.equal(session.rol, 'Cliente');
  assert.equal(session.idCliente, '7');
  assert.throws(() => sessionFromApi({ nombre_completo: 'Admin cliente', puede_administrar_portal: 'true', id_cliente: 7 }));
});
