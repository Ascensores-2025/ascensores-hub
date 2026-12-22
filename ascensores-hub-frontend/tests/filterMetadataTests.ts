import { test } from 'node:test';
import { strict as assert } from 'node:assert';
import { clearFilterMetadataCache, portalRepository, resetPortalSession } from '../src/api/portalRepository';

const body = { vista: 'resumen', clientes: [], locaciones: [], maquinas: [], estados: [], anios: [], meses: [], seleccion_inicial: { locaciones: [], maquinas: [], anios: [], meses: [], estados: [] }, disponibilidad: { maquinas: false, estados: false, periodos: false }, contenido_disponible: false };

test('filter metadata deduplicates, expires, retries failures, and protects replacement requests after clear', async () => {
  const originalFetch = globalThis.fetch;
  const originalNow = Date.now;
  let now = 10_000;
  Date.now = () => now;
  let calls = 0;
  let failNext = false;
  let delayedCalls = 0;
  const delayed: ((response: Response) => void)[] = [];
  globalThis.fetch = async () => {
    calls += 1;
    if (delayedCalls > 0) {
      delayedCalls -= 1;
      return new Promise<Response>((resolve) => delayed.push(resolve));
    }
    if (failNext) { failNext = false; return new Response('', { status: 503 }); }
    return Response.json(body);
  };
  try {
    clearFilterMetadataCache();
    const one = portalRepository.obtenerFiltros('resumen');
    const two = portalRepository.obtenerFiltros('resumen');
    assert.equal(calls, 1);
    await Promise.all([one, two]);
    await portalRepository.obtenerFiltros('resumen');
    assert.equal(calls, 1);
    now += 60_001;
    await portalRepository.obtenerFiltros('resumen');
    assert.equal(calls, 2);
    clearFilterMetadataCache();
    failNext = true;
    await assert.rejects(portalRepository.obtenerFiltros('resumen'));
    await portalRepository.obtenerFiltros('resumen');
    assert.equal(calls, 4);
    clearFilterMetadataCache();
    delayedCalls = 2;
    const oldRequest = portalRepository.obtenerFiltros('resumen');
    clearFilterMetadataCache();
    const replacement = portalRepository.obtenerFiltros('resumen');
    assert.equal(calls, 6);
    delayed[0]!(Response.json({ ...body, vista: 'stale' }));
    await oldRequest;
    const dedupedReplacement = portalRepository.obtenerFiltros('resumen');
    assert.equal(calls, 6);
    delayed[1]!(Response.json(body));
    await Promise.all([replacement, dedupedReplacement]);
    await portalRepository.obtenerFiltros('resumen');
    assert.equal(calls, 6);
  } finally {
    clearFilterMetadataCache();
    globalThis.fetch = originalFetch;
    Date.now = originalNow;
  }
});

test('metadata conserva períodos y separa la caché por cliente', async (context) => {
  context.after(clearFilterMetadataCache);
  clearFilterMetadataCache();
  const calls: string[] = [];
  const metadata = { ...body, vista: 'preventivos', anios: [2024, 2025, 2026], meses: [1, 2], seleccion_inicial: { ...body.seleccion_inicial, anios: [2025], meses: [2] } };
  context.mock.method(globalThis, 'fetch', async (input: string) => { calls.push(String(input)); return Response.json(metadata); });
  assert.deepEqual(await portalRepository.obtenerFiltros('preventivos', 7), metadata);
  await portalRepository.obtenerFiltros('preventivos', 7);
  await portalRepository.obtenerFiltros('preventivos', 8);
  assert.equal(calls.length, 2);
  assert.match(calls[0]!, /view=preventivos&cliente_id=7$/);
  assert.match(calls[1]!, /cliente_id=8$/);
});

test('separa el catalogo y resultados pendientes por sesion', async (context) => {
  context.after(clearFilterMetadataCache);
  const resolve: ((response: Response) => void)[] = [];
  context.mock.method(globalThis, 'fetch', () => new Promise<Response>((done) => resolve.push(done)));
  const old = portalRepository.obtenerFiltros('correctivos', 7, true);
  const revoked = assert.rejects(old, { name: 'AbortError' });
  resetPortalSession();
  const next = portalRepository.obtenerFiltros('correctivos', 7, true);
  assert.equal(resolve.length, 2);
  resolve[1]!(Response.json({ ...body, vista: 'new' }));
  resolve[0]!(Response.json({ ...body, vista: 'old' }));
  await Promise.all([revoked, next]);
  assert.equal((await portalRepository.obtenerFiltros('correctivos', 7, true)).vista, 'new');
});
