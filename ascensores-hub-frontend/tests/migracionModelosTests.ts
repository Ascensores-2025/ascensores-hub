import test from 'node:test';
import assert from 'node:assert/strict';
import { migrarDatosGuardados } from '../src/mocks/migrarDatosGuardados.ts';
import { repositorioSimulado } from '../src/mocks/repositorioSimulado.ts';

test('los nombres anteriores conservan la sesión y la relación con el cliente', () => {
  const anterior = { name: 'Ana', username: 'ana@demo.local', role: 'Cliente', clientId: 'cli-01' };
  const esperado = {
    nombre: 'Ana',
    nombreUsuario: 'ana@demo.local',
    rol: 'Cliente',
    idCliente: 'cli-01',
  };
  assert.deepEqual(migrarDatosGuardados(anterior), esperado);
  assert.equal(anterior.clientId, 'cli-01');
  assert.deepEqual(migrarDatosGuardados(esperado), esperado);
  assert.equal(migrarDatosGuardados(null), null);
});

test('la migración conserva IDs, sedes, datos adicionales y campos en español', () => {
  const anterior = [
    { id: 'cli-01', name: 'Empresa', ruc: '20900000001', locations: ['Sede A'], active: true },
    {
      id: 'usr-01',
      name: 'Anterior',
      nombre: 'Actual',
      clientId: 'cli-01',
      active: false,
      extra: 'conservar',
    },
  ];
  assert.deepEqual(migrarDatosGuardados(anterior), [
    { id: 'cli-01', nombre: 'Empresa', ruc: '20900000001', locaciones: ['Sede A'], activo: true },
    { id: 'usr-01', nombre: 'Actual', idCliente: 'cli-01', activo: false, extra: 'conservar' },
  ]);
});

test('el repositorio de pruebas no accede al almacenamiento web', async (context) => {
  const descriptor = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  let accesses = 0;
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    get() { accesses += 1; throw new Error('El repositorio debe usar memoria'); },
  });
  context.after(() => {
    if (descriptor) Object.defineProperty(globalThis, 'localStorage', descriptor);
    else Reflect.deleteProperty(globalThis, 'localStorage');
  });
  const [cliente] = await repositorioSimulado.listarClientes();
  assert.equal(cliente!.nombre, 'Banco de Crédito del Perú');
  repositorioSimulado.guardarSesion({ nombre: 'Ana', rol: 'Cliente', idCliente: cliente!.id });
  assert.equal(repositorioSimulado.obtenerSesion()?.idCliente, cliente!.id);
  repositorioSimulado.cerrarSesion();
  assert.equal(repositorioSimulado.obtenerSesion(), null);
  assert.equal(accesses, 0);
});
