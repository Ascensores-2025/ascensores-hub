import test from 'node:test';
import assert from 'node:assert/strict';
import { correctiveIndicatorRows, correctiveMonthlyCounts } from '../src/features/corrective/correctiveAnalytics.ts';
import { mantenimientosCorrectivos } from '../src/mocks/datosSimulados.ts';

const filters = { idCliente: '', locacion: [], estado: '', busqueda: '', mes: [] };

test('los indicadores conservan todos los estados y máquinas de los períodos y sedes elegidos', () => {
  const base = mantenimientosCorrectivos[0]!;
  const rows = [
    { ...base, id: 'a', idMaquina: 'm1', fecha: '2026-10-01', locacion: 'Sede A', estado: 'Completado' as const },
    { ...base, id: 'b', idMaquina: 'm2', fecha: '2026-11-01', locacion: 'Sede A', estado: 'Pendiente' as const },
    { ...base, id: 'c', fecha: '2026-09-01', locacion: 'Sede A' },
    { ...base, id: 'd', fecha: '2026-10-01', locacion: 'Sede B' },
    { ...base, id: 'e', fecha: '2026-10-01', locacion: 'Sede A', idCliente: 'otro' },
  ];
  const selected = { ...filters, idCliente: base.idCliente, locacion: ['Sede A'], mes: ['2026-10', '2026-11'] };
  const expected = correctiveIndicatorRows(rows, selected);
  assert.deepEqual(expected.map((row) => row.id), ['a', 'b']);
  for (const estado of ['Pendiente', 'Completado', ['En curso', 'Pendiente']]) {
    assert.deepEqual(correctiveIndicatorRows(rows, { ...selected, estado, busqueda: 'sin coincidencias' }), expected);
  }
  assert.equal(correctiveIndicatorRows(rows, { ...selected, mes: ['2026-10'] }).length, 1);
  assert.equal(correctiveIndicatorRows(rows, { ...selected, locacion: ['Sede B'] })[0]?.id, 'd');
});

test('el gráfico mensual no cambia al filtrar estado o buscar en el detalle', () => {
  const expected = correctiveMonthlyCounts(mantenimientosCorrectivos, filters, '2026-11');
  assert.deepEqual(correctiveMonthlyCounts(mantenimientosCorrectivos, { ...filters, estado: ['Pendiente'], busqueda: 'sin coincidencias' }, '2026-11'), expected);
});
