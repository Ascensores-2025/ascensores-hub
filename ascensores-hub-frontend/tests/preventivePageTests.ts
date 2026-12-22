import test from 'node:test';
import assert from 'node:assert/strict';
import { preventiveParams } from '../src/api/portalRepository.ts';
import { createDebouncedCall, createLatestRequestGuard } from '../src/utils/asyncRequest.ts';

test('serializa IDs y meses repetidos, años del gráfico y búsqueda global con nombres canónicos', () => {
  const params = new URLSearchParams(preventiveParams({ cliente_ids: [3, 8], local_ids: [11], maquina_ids: [20], periodos: ['2025-02', '2026-11'], years: [2025, 2026], estados: ['Completo', 'Regularizar firma'], q: ' motor ', numero_registro: '78', servicio: 'inspección', sort_by: 'numero_registro', sort_order: 'desc', limit: 6, offset: 12 }));
  assert.deepEqual(params.getAll('cliente_ids'), ['3', '8']);
  assert.deepEqual(params.getAll('periodos'), ['2025-02', '2026-11']);
  assert.deepEqual(params.getAll('years'), ['2025', '2026']);
  assert.deepEqual(params.getAll('estados'), ['Completo', 'Regularizar firma']);
  assert.equal(params.get('maquina_ids'), '20');
  assert.equal(params.get('q'), ' motor ');
  assert.equal(params.get('numero_registro'), '78');
  assert.equal(params.get('servicio'), 'inspección');
  assert.equal(params.get('offset'), '12');
  assert.equal(params.get('export'), null);
});

test('el debounce reemplaza entradas anteriores y permite cancelar al desmontar', () => {
  const scheduled: { id: number; callback: () => void; delay: number }[] = [];
  const cancelled = new Set<number>();
  const schedule = ((callback: () => void, delay: number) => { const id = scheduled.length + 1; scheduled.push({ id, callback, delay }); return id; }) as unknown as typeof setTimeout;
  const cancel = ((id: number) => { cancelled.add(Number(id)); }) as typeof clearTimeout;
  const output: string[] = [];
  const debounced = createDebouncedCall((value: string) => output.push(value), 300, schedule, cancel);
  debounced('m'); debounced('mo'); debounced('motor');
  for (const job of scheduled) if (!cancelled.has(job.id)) job.callback();
  assert.deepEqual(scheduled.map((job) => job.delay), [300, 300, 300]);
  assert.deepEqual(output, ['motor']);
  debounced('cancelado'); debounced.cancel();
  for (const job of scheduled) if (!cancelled.has(job.id) && job.id > 3) job.callback();
  assert.deepEqual(output, ['motor']);
});

test('ignora resultados que llegan tarde de una consulta anterior', () => {
  const guard = createLatestRequestGuard();
  const oldRequest = guard.begin();
  const currentRequest = guard.begin();
  assert.equal(guard.isCurrent(oldRequest), false);
  assert.equal(guard.isCurrent(currentRequest), true);
});
