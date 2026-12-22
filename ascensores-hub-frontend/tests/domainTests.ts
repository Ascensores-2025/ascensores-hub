import test from 'node:test';
import assert from 'node:assert/strict';
import {
  clientes,
  maquinas,
  llamadas,
  mantenimientosPreventivos,
  usuariosPortal,
} from '../src/mocks/datosSimulados.ts';
import { repositorioSimulado } from '../src/mocks/repositorioSimulado.ts';

// El repositorio debe seguir funcionando sin localStorage (navegadores restringidos y SSR).
Object.defineProperty(globalThis, 'localStorage', {
  configurable: true,
  get() {
    throw new Error('Storage blocked');
  },
});

test('fixtures conservan relaciones entre cliente, localidad y equipo', () => {
  assert.equal(clientes.length, 1);
  assert.equal(clientes[0]!.nombre, 'Banco de Crédito del Perú');
  assert.equal(clientes[0]!.locaciones.length, 6);
  assert.equal(maquinas.length, 24);
  assert.ok(llamadas.length > 100);
  assert.equal(mantenimientosPreventivos.length, 33 + 6 * maquinas.length);
  for (const records of [clientes, maquinas, llamadas, mantenimientosPreventivos, usuariosPortal]) {
    assert.equal(new Set(records.map((record) => record.id)).size, records.length);
  }
  assert.equal(new Set(maquinas.map((item) => item.codigo)).size, maquinas.length);
  for (const client of clientes) {
    const machines = maquinas.filter((item) => item.idCliente === client.id);
    assert.equal(machines.length, 24);
    assert.ok(machines.filter((item) => item.estado === 'Provisional').length >= 2);
    for (const item of machines) {
      assert.ok(mantenimientosPreventivos.some((record) => record.idMaquina === item.id));
      assert.ok(llamadas.some((record) => record.idMaquina === item.id));
    }
  }
  for (const item of maquinas) {
    const client = clientes.find((client) => client.id === item.idCliente);
    assert.ok(client);
    assert.ok(client.locaciones.includes(item.locacion));
    assert.ok(['Operativo', 'Parado', 'Provisional'].includes(item.estado));
  }
  for (const event of [...llamadas, ...mantenimientosPreventivos]) {
    const item = maquinas.find((item) => item.id === event.idMaquina);
    assert.ok(item);
    assert.equal(event.idCliente, item.idCliente);
    assert.equal(event.locacion, item.locacion);
    assert.equal(event.codigoMaquina, item.codigo);
    assert.equal(event.ubicacionMaquina, item.nombre);
    assert.ok(Number.isFinite(Date.parse(event.fecha)));
  }
  for (const event of llamadas) {
    assert.ok(['Pendiente', 'En atención', 'Resuelta'].includes(event.estado));
    assert.ok(event.minutos >= 0);
    assert.equal(
      event.estadoOperativo,
      maquinas.find((item) => item.id === event.idMaquina)?.estado,
    );
    assert.ok(['Operativo', 'Parado', 'Provisional'].includes(event.estadoOperativo));
    assert.ok(event.elementoUtilizado && event.observacion);
  }
  for (const event of mantenimientosPreventivos) {
    assert.ok(['Completado', 'En curso', 'Pendiente'].includes(event.estado));
    if (event.estado === 'Pendiente')
      assert.ok(
        ['Pendiente de firma', 'Pendiente de aprobación'].includes(event.motivoPendiente ?? ''),
      );
    else assert.equal(event.motivoPendiente, undefined);
  }
  for (const status of ['Completado', 'En curso', 'Pendiente'])
    assert.ok(mantenimientosPreventivos.some((event) => event.estado === status));
  for (const reason of ['Pendiente de firma', 'Pendiente de aprobación'])
    assert.ok(mantenimientosPreventivos.some((event) => event.motivoPendiente === reason));
  for (const user of usuariosPortal.filter((user) => user.rol === 'Cliente')) {
    const client = clientes.find((client) => client.id === user.idCliente);
    assert.ok(client);
    assert.ok(user.locaciones.every((location) => client.locaciones.includes(location)));
  }
});

test('editar BCP y sus usuarios no duplica registros ni altera otros usuarios', async () => {
  const originalClients = await repositorioSimulado.listarClientes();

  const changedClient = { ...originalClients[0]!, nombre: 'Banco de Crédito del Perú actualizado' };
  await repositorioSimulado.guardarCliente(changedClient);
  const savedClients = await repositorioSimulado.listarClientes();
  assert.equal(savedClients.length, originalClients.length);
  assert.equal(
    savedClients.find((item) => item.id === changedClient.id)?.nombre,
    changedClient.nombre,
  );
  assert.equal(clientes[0]!.nombre, originalClients[0]!.nombre);

  const originalUsers = await repositorioSimulado.listarUsuarios();
  const changedUser = { ...originalUsers[1]!, nombre: 'Nombre actualizado' };
  await repositorioSimulado.guardarUsuario(changedUser);
  const savedUsers = await repositorioSimulado.listarUsuarios();
  assert.equal(savedUsers.length, originalUsers.length);
  assert.equal(savedUsers.find((item) => item.id === changedUser.id)?.nombre, changedUser.nombre);
  assert.deepEqual(
    savedUsers.filter((item) => item.id !== changedUser.id),
    originalUsers.filter((item) => item.id !== changedUser.id),
  );

  const newUser = { ...changedUser, id: 'usr-test', nombreUsuario: 'test@demo.local' };
  await repositorioSimulado.guardarUsuario(newUser);
  await repositorioSimulado.guardarUsuario({ ...newUser, activo: false });
  assert.equal((await repositorioSimulado.listarUsuarios()).length, originalUsers.length + 1);
  assert.equal(
    (await repositorioSimulado.listarUsuarios()).find((item) => item.id === newUser.id)?.activo,
    false,
  );
});

test('las listas y la sesión devuelven copias, y cerrarSesion borra la sesión', async () => {
  const items = await repositorioSimulado.listarMaquinas();
  items[0]!.marca = 'Alterada';
  assert.notEqual((await repositorioSimulado.listarMaquinas())[0]!.marca, 'Alterada');
  repositorioSimulado.guardarSesion({
    nombre: 'Demo',
    rol: 'Cliente',
    idCliente: clientes[0]!.id,
  });
  const session = repositorioSimulado.obtenerSesion();
  assert.equal(session?.idCliente, clientes[0]!.id);
  session!.nombre = 'Modificada fuera del repositorio';
  assert.equal(repositorioSimulado.obtenerSesion()?.nombre, 'Demo');
  repositorioSimulado.cerrarSesion();
  assert.equal(repositorioSimulado.obtenerSesion(), null);
});
