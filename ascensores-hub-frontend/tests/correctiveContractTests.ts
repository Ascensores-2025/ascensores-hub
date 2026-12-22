import test from 'node:test';
import assert from 'node:assert/strict';
import { correctiveParams, correctiveCertificate } from '../src/api/correctiveContracts.ts';
import { requestCompletionHistory } from '../src/features/corrective/correctiveRequestProgress.ts';

test('el acumulado de noviembre incluye correctivos de meses anteriores', () => {
  const periods = [
    ...Array<string>(32).fill('2026-08'),
    ...Array<string>(8).fill('2026-10'),
    '2026-11', null, null, null,
  ];
  const work = periods.map((period, index) => ({
    id_mantenimiento: index + 1,
    numero_registro: index + 1,
    nro_tarea: null,
    estado: index === 0 ? 'Observado' : period ? 'Completado' : 'Pendiente',
    fecha_salida: period ? `${period}-01T12:00:00-05:00` : null,
    periodo_finalizacion: period,
  }));
  const history = requestCompletionHistory(work, ['2026-11'], '2026-11');
  assert.equal(history.timeline.length, 12);
  assert.equal(history.timeline[0]?.period, '2025-12');
  assert.deepEqual(history.timeline.find((month) => month.period === '2026-08')?.completion, {
    total: 32, states: new Map([['Observado', 1], ['Completado', 31]]),
  });
  assert.equal(history.timeline[11]?.selected, true);
  assert.equal(history.accumulated, 41);
  assert.deepEqual(history.timeline[11]?.completion, {
    total: 1, states: new Map([['Completado', 1]]),
  });
  const later = requestCompletionHistory(work, ['2027-10'], '2027-10');
  assert.equal(later.earlier, 40);
  assert.equal(later.accumulated, 41);
});

test('serializa filtros repetidos y paginación del API correctivo', () => {
  const params = new URLSearchParams(
    correctiveParams({
      cliente_ids: [2],
      local_ids: [3, 4],
      periodos: ['2026-11'],
      estados: ['Pendiente'],
      nro_tarea: '12345',
      numero_solicitud: 'SOL-2026-1',
      trabajo: 'cable',
      limit: 24,
      offset: 24,
    }),
  );
  assert.deepEqual(params.getAll('local_ids'), ['3', '4']);
  assert.equal(params.get('trabajo'), 'cable');
  assert.equal(params.get('nro_tarea'), '12345');
  assert.equal(params.get('numero_solicitud'), 'SOL-2026-1');
  assert.equal(params.get('offset'), '24');
});

test('certificado conserva llegada ausente y observación sin inventar monto', () => {
  const record = correctiveCertificate({
    numero_registro: 42,
    fecha_llegada: null,
    fecha_salida: null,
    fecha_periodo: '2026-11-01',
    trabajo: 'Trabajo',
    observacion: 'Detalle',
    local: 'Sede',
    distrito: null,
    unidad: 'U1',
    maquina: 'Equipo',
    estado: null,
    tecnico: null,
    supervisor: null,
  } as never);
  assert.equal(record.fecha, '');
  assert.equal(record.observacion, 'Detalle');
  assert.equal(record.id, '42');
  assert.equal('monto' in record, false);
});
