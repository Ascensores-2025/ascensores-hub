import test from 'node:test';
import assert from 'node:assert/strict';
import { correctiveMonthlyCounts } from '../src/features/corrective/correctiveAnalytics.ts';
import { mantenimientosCorrectivos } from '../src/mocks/datosSimulados.ts';

test('cuenta los últimos doce meses y respeta el contexto sin limitarse al mes filtrado', () => {
  const sample = mantenimientosCorrectivos[0]!;
  const rows = [
    { ...sample, fecha: '2025-11-01', idCliente: 'a' },
    { ...sample, fecha: '2026-10-01', idCliente: 'a' },
    { ...sample, fecha: '2026-10-02', idCliente: 'b' },
    { ...sample, fecha: '2025-10-01', idCliente: 'a' },
  ];
  const points = correctiveMonthlyCounts(
    rows,
    { idCliente: 'a', locacion: '', estado: '', busqueda: '', mes: '2026-10' },
    '2026-10',
  );
  assert.equal(points.length, 12);
  assert.equal(points[0]!.period, '2025-11');
  assert.equal(points[0]!.total, 1);
  assert.equal(points[11]!.total, 1);
  assert.equal(points[1]!.total, 0);
});

test('separa los completados de los trabajos que faltan en cada mes', () => {
  const sample = mantenimientosCorrectivos[0]!;
  const rows = [
    { ...sample, fecha: '2026-10-01', estado: 'Completado' as const },
    { ...sample, fecha: '2026-10-02', estado: 'Pendiente' as const },
    { ...sample, fecha: '2026-10-03', estado: 'En curso' as const },
  ];
  const point = correctiveMonthlyCounts(
    rows,
    { idCliente: '', locacion: '', estado: '', busqueda: '', mes: '' },
    '2026-10',
  )[11]!;
  assert.equal(point.total, 3);
  assert.equal(point.completed, 1);
  assert.equal(point.remaining, 2);
});

