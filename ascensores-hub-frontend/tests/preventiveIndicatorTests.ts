import test from 'node:test';
import assert from 'node:assert/strict';
import { preventiveIndicatorRows } from '../src/features/operations/maintenanceAnalytics.ts';
import { mantenimientosPreventivos } from '../src/mocks/datosSimulados.ts';

test('los índices preventivos solo filtran por cliente, locación y período', () => {
  const base = mantenimientosPreventivos[0]!;
  const rows = [
    { ...base, id: 'a', idCliente: 'cliente', idMaquina: 'm1', fecha: '2026-10-01', locacion: 'Sede A', estado: 'Completado' as const },
    { ...base, id: 'b', idCliente: 'cliente', idMaquina: 'm2', fecha: '2026-11-01', locacion: 'Sede A', estado: 'Pendiente' as const },
    { ...base, id: 'c', idCliente: 'cliente', fecha: '2026-09-01', locacion: 'Sede A' },
    { ...base, id: 'd', idCliente: 'cliente', fecha: '2026-10-01', locacion: 'Sede B' },
    { ...base, id: 'e', idCliente: 'otro', fecha: '2026-10-01', locacion: 'Sede A' },
  ];
  const filters = { idCliente: 'cliente', locacion: ['Sede A'], mes: ['2026-10', '2026-11'], estado: '', busqueda: '' };
  const expected = preventiveIndicatorRows(rows, filters);
  assert.deepEqual(expected.map((row) => row.id), ['a', 'b']);
  for (const estado of ['Pendiente', 'Completado', ['Pendiente', 'En curso']]) {
    assert.deepEqual(preventiveIndicatorRows(rows, { ...filters, estado, busqueda: 'sin coincidencias' }), expected);
  }
  assert.deepEqual(preventiveIndicatorRows(rows, { ...filters, mes: ['2026-10'] }).map((row) => row.id), ['a']);
  assert.deepEqual(preventiveIndicatorRows(rows, { ...filters, locacion: ['Sede B'] }).map((row) => row.id), ['d']);
  assert.deepEqual(preventiveIndicatorRows(rows, { ...filters, idCliente: 'otro' }).map((row) => row.id), ['e']);
});
