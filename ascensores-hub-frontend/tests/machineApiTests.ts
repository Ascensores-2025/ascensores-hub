import test from 'node:test';
import assert from 'node:assert/strict';
import { portalRepository } from '../src/api/portalRepository';

test('la ficha consulta la máquina elegida y mapea datos reales e historial completo', async (context) => {
  context.mock.method(globalThis, 'fetch', async (url, options) => {
    assert.equal(String(url), '/api/v1/machines/42');
    assert.equal(options?.credentials, 'same-origin');
    assert.equal(new Headers(options?.headers).has('Authorization'), false);
    return new Response(JSON.stringify({
      id: 42, edad: 12.5, anio_instalacion: 2014, marca: 'OTIS', modelo: 'GEN2',
      capacidad_carga: 1350, pasajeros: 18, tipo_maquina: 'PASAJEROS',
      estado_maquina: 'Parado',
      tecnico: null, supervisor: 'Rosa', ultimo_mantenimiento: '2026-11-15T10:00:00-05:00',
      historial: [{ id_mantenimiento: 8, numero_registro: 999, nro_tarea_of: 81, tipo: 'Correctivo',
        fecha: '2026-11-15T10:00:00-05:00', detalle: 'Cambio de cable', estado: 'Regularizar firma',
        tecnico: null, supervisor: 'Rosa' }],
    }));
  });
  const result = await portalRepository.obtenerFichaMaquina('42');
  assert.equal(result.edad, 12.5);
  assert.equal(result.anioInstalacion, 2014);
  assert.equal(result.capacidadKg, 1350);
  assert.equal(result.capacidadPersonas, 18);
  assert.equal(result.categoria, 'PASAJEROS');
  assert.equal(result.estado, 'Parado / Inoperativo');
  assert.equal(result.tecnico, undefined);
  assert.equal(result.supervisor, 'Rosa');
  assert.equal(result.ultimoMantenimiento, '2026-11-15T10:00:00-05:00');
  assert.deepEqual(result.historial, [{ key: 'correctivo:8', id: '81', tipo: 'Correctivo',
    fecha: '2026-11-15T10:00:00-05:00', detalle: 'Cambio de cable', estado: 'Regularizar firma',
    tecnico: '', supervisor: 'Rosa' }]);
});
