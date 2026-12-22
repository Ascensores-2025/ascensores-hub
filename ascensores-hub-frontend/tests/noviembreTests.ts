import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  clientes,
  llamadas,
  mantenimientosPreventivos,
  mantenimientosCorrectivos,
} from '../src/mocks/datosSimulados';

test('hay actividad simulada de noviembre en cada tipo de servicio', () => {
  for (const registros of [llamadas, mantenimientosPreventivos, mantenimientosCorrectivos]) {
    assert.ok(registros.some((registro) => registro.fecha.startsWith('2026-11-01')));
  }
});

test('hay emergencias en cada sede durante la primera semana de noviembre', () => {
  for (let day = 1; day <= 7; day++) {
    const fecha = `2026-11-${String(day).padStart(2, '0')}`;
    assert.equal(
      new Set(
        llamadas
          .filter((record) => record.fecha.startsWith(fecha))
          .map((record) => record.locacion),
      ).size,
      6,
    );
  }
});
test('noviembre permite probar llamadas pendientes y atendidas en cada sede', () => {
  for (const locacion of clientes[0]!.locaciones) {
    const records = llamadas.filter(
      (row) => row.locacion === locacion && row.fecha.startsWith('2026-11-'),
    );
    const pending = records.filter((row) => row.estado === 'Pendiente');
    assert.equal(pending.length, 2);
    assert.ok(records.some((row) => row.estado === 'Resuelta'));
    assert.ok(
      pending.every((row) => row.minutos === 0 && !row.mecanicoEmergencia && !row.tipoReclamoFinal),
    );
  }
});
