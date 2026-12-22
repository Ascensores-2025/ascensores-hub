import { test } from 'node:test';
import { strict as assert } from 'node:assert';
import { sessionFromApi } from '../src/api/sessionFromApi';
import { loginWithApi, logoutFromApi, portalRepository, requestPortalResponse, restoreApiSession } from '../src/api/portalRepository';

const profile = { nombre_completo: 'Ana Pérez', puede_administrar_portal: false, id_cliente: 12 };

test('adapta el perfil mínimo y exige un cliente para el acceso de cliente', () => {
  assert.deepEqual(sessionFromApi(profile), { nombre: 'Ana Pérez', rol: 'Cliente', idCliente: '12' });
  assert.deepEqual(sessionFromApi({ ...profile, puede_administrar_portal: true, id_cliente: null }), {
    nombre: 'Ana Pérez', rol: 'Administrador', idCliente: '',
  });
  assert.throws(() => sessionFromApi({ ...profile, id_cliente: null }));
  assert.throws(() => sessionFromApi({ nombre_completo: 'Ana Pérez', codigo_rol: 'superadmin' }));
});

test('restaura, inicia y termina una sesión mediante la API del mismo origen', async (context) => {
  const calls: Array<{ path: string; options: RequestInit }> = [];
  context.mock.method(globalThis, 'fetch', async (input: string, options: RequestInit) => {
    calls.push({ path: input, options });
    if (options.method === 'DELETE') return new Response(null, { status: 204 });
    return Response.json(profile);
  });
  await restoreApiSession();
  await loginWithApi('ana', 'clave-de-prueba', 'cliente');
  await logoutFromApi();

  assert.deepEqual(calls.map(({ path, options }) => [path, options.method ?? 'GET']), [
    ['/api/v1/auth/session', 'GET'], ['/api/v1/auth/login', 'POST'], ['/api/v1/auth/session', 'DELETE'],
  ]);
  for (const { options } of calls) {
    const headers = new Headers(options.headers);
    assert.equal(options.credentials, 'same-origin');
    assert.equal(headers.has('Authorization'), false);
    assert.equal(headers.get('X-Ascensores-Request'), options.method ? '1' : null);
  }
});

test('401 en restauración es sesión ausente y un fallo de cierre llega al usuario', async (context) => {
  context.mock.method(globalThis, 'fetch', async (_input: string, options: RequestInit) =>
    new Response(null, { status: options.method === 'DELETE' ? 503 : 401 }));
  assert.equal(await restoreApiSession(), null);
  await assert.rejects(logoutFromApi(), { status: 503 });
});

test('una consulta iniciada bajo una sesión anterior no entrega datos tras volver a iniciar sesión', async (context) => {
  let respond: (response: Response) => void = () => {};
  context.mock.method(globalThis, 'fetch', (input: string) =>
    input.endsWith('/auth/login')
      ? Promise.resolve(Response.json(profile))
      : new Promise<Response>((resolve) => { respond = resolve; }));
  const oldRequest = requestPortalResponse('/filters?view=resumen');
  await loginWithApi('ana', 'clave-de-prueba', 'cliente');
  respond(Response.json({ vista: 'anterior' }));
  await assert.rejects(oldRequest, { name: 'AbortError' });
});

test('Resumen descarta la carga inicial cancelada y consulta al cambiar el período', async (context) => {
  const fetch = context.mock.method(globalThis, 'fetch', async () => Response.json({ cliente_id: 12 }));
  const initial = new AbortController();
  const query = 'periodo=2026-12&incluir_filtros=true';
  const cancelled = portalRepository.cargarResumen(query, initial.signal);
  initial.abort();

  const active = new AbortController();
  await Promise.all([
    assert.rejects(cancelled, { name: 'AbortError' }),
    portalRepository.cargarResumen(query, active.signal),
  ]);
  assert.equal(fetch.mock.callCount(), 1);

  await portalRepository.cargarResumen('periodo=2026-11&incluir_filtros=true', active.signal);
  assert.deepEqual(fetch.mock.calls.map(({ arguments: [path] }) => path), [
    '/api/v1/overview?periodo=2026-12&incluir_filtros=true',
    '/api/v1/overview?periodo=2026-11&incluir_filtros=true',
  ]);
});

test('Emergencias reutiliza la primera página y conserva el cliente al pedir más filas', async (context) => {
  const row = { id: '1', id_maquina: '1', id_cliente: 12 };
  let total = 1;
  const fetch = context.mock.method(globalThis, 'fetch', async (path: string) =>
    path.includes('/dashboard?')
      ? Response.json({ cliente_id: 12, filtros: {}, metricas: {}, pagina: { items: [row], total, limit: 100, offset: 0 } })
      : Response.json({ items: [{ ...row, id: '2' }], total, limit: 100, offset: 1 }));
  const signal = new AbortController().signal;
  const query = 'anios=2026&meses=12';

  const first = await portalRepository.cargarPanelEmergencias(query, signal);
  assert.equal(first.llamadas.length, 1);
  assert.equal(fetch.mock.callCount(), 1);

  total = 2;
  const second = await portalRepository.cargarPanelEmergencias(query, signal);
  assert.equal(second.llamadas.length, 2);
  assert.deepEqual(fetch.mock.calls.map(({ arguments: [path] }) => path), [
    '/api/v1/emergencies/dashboard?anios=2026&meses=12',
    '/api/v1/emergencies/dashboard?anios=2026&meses=12',
    '/api/v1/emergencies/page?anios=2026&meses=12&cliente_id=12&limit=100&offset=1',
  ]);
});

test('limpia solo el prefijo demo y la credencial anterior', async () => {
  const { clearLegacyPortalStorage } = await import('../src/api/legacyPortalStorage');
  function storage(keys: string[]) {
    const data = new Set(keys);
    return {
      data,
      get length() { return data.size; },
      key(index: number) { return [...data][index] ?? null; },
      removeItem(key: string) { data.delete(key); },
    };
  }
  const local = storage(['ascensoresHub.demo.session', 'ascensoresHub.demo.users', 'otro.demo']);
  const tab = storage(['ascensoresHub.api.token', 'otro.token']);
  clearLegacyPortalStorage(local, tab);
  assert.deepEqual([...local.data], ['otro.demo']);
  assert.deepEqual([...tab.data], ['otro.token']);
});
