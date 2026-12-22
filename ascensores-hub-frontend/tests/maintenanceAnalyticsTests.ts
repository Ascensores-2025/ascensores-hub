import test from 'node:test';
import assert from 'node:assert/strict';
import { mantenimientosPreventivos } from '../src/mocks/datosSimulados.ts';
import {
  monthlyCompletion,
  pendingByLocation,
} from '../src/features/operations/maintenanceAnalytics.ts';
const filters = { idCliente: '', locacion: '', estado: '', busqueda: '', mes: '' };

test('ranking cuenta solo pendientes y respeta período y cliente', () => {
  const selected = { ...filters, mes: '2026-10', idCliente: 'cli-01', estado: 'Completado' };
  const expected = mantenimientosPreventivos.filter(
    (row) =>
      row.estado === 'Pendiente' &&
      row.idCliente === selected.idCliente &&
      row.fecha.startsWith(selected.mes),
  );
  const ranking = pendingByLocation(mantenimientosPreventivos, selected);
  assert.equal(
    ranking.reduce((total, point) => total + point.value, 0),
    expected.length,
  );
  assert.ok(ranking.every((point, index) => !index || ranking[index - 1]!.value >= point.value));
});
test('cumplimiento conserva el denominador completo y distingue meses vacíos de 0%', () => {
  const points = monthlyCompletion(
    mantenimientosPreventivos,
    { ...filters, mes: '2026-09', estado: 'Completado' },
    2026,
  );
  assert.equal(points.length, 12);
  assert.equal(points[0]!.percentage, null);
  assert.equal(points[8]!.percentage, 0);
  assert.equal(points[9]!.total, 26);
  assert.equal(points[9]!.completed, 22);
  assert.equal(points[9]!.percentage, 84.6);
});
test('gráficos conservan ubicación y búsqueda sin mezclar contexto', () => {
  const row = mantenimientosPreventivos[0]!;
  const selected = {
    ...filters,
    idCliente: row.idCliente,
    locacion: row.locacion,
    busqueda: row.idMaquina,
  };
  const points = monthlyCompletion(mantenimientosPreventivos, selected, 2026);
  const expected = mantenimientosPreventivos.filter(
    (item) =>
      item.idCliente === row.idCliente &&
      item.locacion === row.locacion &&
      item.idMaquina === row.idMaquina,
  );
  assert.equal(
    points.reduce((total, point) => total + point.total, 0),
    expected.length,
  );
  assert.deepEqual(
    pendingByLocation(mantenimientosPreventivos, { ...selected, busqueda: 'SIN-RESULTADOS' }),
    [],
  );
});
