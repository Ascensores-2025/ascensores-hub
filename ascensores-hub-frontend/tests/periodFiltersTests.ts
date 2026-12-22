import test from 'node:test';
import assert from 'node:assert/strict';
import { matchesPeriod, selectedPeriods } from '../src/utils/periodFilters.ts';
import { calcularResumen } from '../src/features/catalog/resumenAnalytics.ts';
import { pendingByLocation } from '../src/features/operations/maintenanceAnalytics.ts';
import {
  maquinas,
  llamadas,
  mantenimientosPreventivos,
  mantenimientosCorrectivos,
} from '../src/mocks/datosSimulados.ts';

test('períodos múltiples incluyen solo meses elegidos, incluso de distintos años', () => {
  const periods = ['2025-12', '2026-02'];
  assert.equal(matchesPeriod('2025-12-31T23:00:00', periods), true);
  assert.equal(matchesPeriod('2026-02-01', periods), true);
  assert.equal(matchesPeriod('2026-01-10', periods), false);
  assert.equal(matchesPeriod('2026-12-10', periods), false);
  assert.equal(matchesPeriod('2026-01-10', []), true);
  assert.equal(matchesPeriod('2026-01-10', ''), true);
  assert.equal(matchesPeriod('2026-01-10', '2026-01'), true);
  assert.deepEqual(selectedPeriods(['2026-02', '2025-12', '2026-02']), periods);
});

test('resumen combina períodos sin duplicar registros y ancla evolución al último mes', () => {
  const periods = ['2026-10', '2026-08'];
  const data = {
    maquinas,
    llamadas,
    preventivos: mantenimientosPreventivos,
    correctivos: mantenimientosCorrectivos,
  };
  const result = calcularResumen(
    data,
    { nombre: 'Demo', nombreUsuario: 'demo', rol: 'Administrador', idCliente: '' },
    { idCliente: '', locaciones: [], periodo: periods },
    '2026-10-20',
  );
  assert.deepEqual(
    result.llamadas,
    llamadas.filter((row) => periods.includes(row.fecha.slice(0, 7))),
  );
  assert.equal(
    result.avancePreventivo.total,
    mantenimientosPreventivos.filter((row) => periods.includes(row.fecha.slice(0, 7))).length,
  );
  assert.equal(
    result.avanceCorrectivo.total,
    mantenimientosCorrectivos.filter((row) => periods.includes(row.fecha.slice(0, 7))).length,
  );
  assert.equal(result.evolucion.at(-1)?.periodo, '2026-10');
  assert.equal(new Set(result.llamadas.map((row) => row.id)).size, result.llamadas.length);
});

test('ranking de pendientes suma los meses elegidos conservando el cliente', () => {
  const periods = ['2026-08', '2026-10'];
  const ranking = pendingByLocation(mantenimientosPreventivos, {
    idCliente: 'cli-01',
    locacion: '',
    estado: '',
    busqueda: '',
    mes: periods,
  });
  const expected = mantenimientosPreventivos.filter(
    (row) =>
      row.idCliente === 'cli-01' &&
      row.estado === 'Pendiente' &&
      periods.includes(row.fecha.slice(0, 7)),
  );
  assert.equal(
    ranking.reduce((sum, row) => sum + row.value, 0),
    expected.length,
  );
  for (const row of ranking)
    assert.equal(row.value, expected.filter((item) => item.locacion === row.name).length);
});
