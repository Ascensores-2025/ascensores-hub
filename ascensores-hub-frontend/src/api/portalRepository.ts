import { emergencyFromApi, type EmergencyMetrics, type EmergencyRow, type OverviewWithFilters } from './dashboardContracts';
import { correctiveParams, type CorrectiveQuery, type CorrectiveRecord, type CorrectiveSummary } from './correctiveContracts';
import { sessionFromApi } from './sessionFromApi';

import {

  clientFromApi,

  clientPagePath,

  type ApiClient,

  type ClientPage,

  type ClientQuery,

} from './clientContracts';

import type { Cliente, MantenimientoCorrectivo, RolCliente, UsuarioPortal } from '../types/modelosDominio';

import { usersFromApi } from './userContracts';
import type { ActividadEquipo } from '../features/elevators/utils/equipmentHistory';
import type { Maquina } from '../types/modelosDominio';
import { machineStatus } from '../features/elevators/utils/machineStatus';

interface ApiMachineDetail {
  id: number;
  marca: string | null;
  modelo: string | null;
  capacidad_carga: number | null;
  pasajeros: number | null;
  tipo_maquina: string | null;
  edad: number | null;
  anio_instalacion: number | null;
  tecnico: string | null;
  supervisor: string | null;
  ultimo_mantenimiento: string | null;
  estado_maquina?: string | null;
  historial: { id_mantenimiento: number; numero_registro: number; nro_tarea_of: number | null; fecha: string;
    tipo: ActividadEquipo['tipo']; detalle: string; estado: string | null;
    tecnico: string | null; supervisor: string | null }[];
}

export type MachineDetail = Pick<Maquina, 'id' | 'marca' | 'modelo' | 'capacidadKg' | 'capacidadPersonas' | 'categoria' | 'edad' | 'anioInstalacion' | 'tecnico' | 'supervisor' | 'ultimoMantenimiento'> & {
  estado?: Maquina['estado'];
  historial: ActividadEquipo[];
};



export const sessionExpiredEvent = 'ascensoresHub:sessionExpired';
const apiBasePath = (import.meta.env?.VITE_API_URL?.trim() || '/api/v1').replace(/\/+$/, '');
if (!/^\/(?:[\w-]+\/)*[\w-]+$/.test(apiBasePath)) {
  throw new Error('VITE_API_URL debe ser una ruta del mismo origen, como /api/v1.');
}
let sessionRequests = new AbortController();



export class ApiError extends Error {

  constructor(readonly status: number) {

    super(`API request failed (${status})`);

  }

}



function fromSnake<T>(record: Record<string, unknown>): T {

  return Object.fromEntries(

    Object.entries(record).map(([key, value]) => [

      key.replace(/_([a-z])/g, (_, letter: string) => letter.toUpperCase()),

      value,

    ]),

  ) as T;

}



async function fetchPortal(path: string, options: RequestInit, authenticated: boolean) {
  const sessionSignal = sessionRequests.signal;
  const signal = authenticated && options.signal
    ? AbortSignal.any([sessionSignal, options.signal])
    : authenticated ? sessionSignal : options.signal;
  const headers = new Headers(options.headers);
  const method = options.method?.toUpperCase() ?? 'GET';
  headers.delete('Authorization');
  if (typeof options.body === 'string' && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }
  if (!['GET', 'HEAD', 'OPTIONS'].includes(method)) headers.set('X-Ascensores-Request', '1');
  const response = await fetch(`${apiBasePath}${path}`, {
    ...options, headers, signal, credentials: 'same-origin', redirect: 'error', cache: 'no-store',
  });
  signal?.throwIfAborted();
  if (response.status === 401 && authenticated) {
    resetPortalSession();
    globalThis.window?.dispatchEvent(new Event(sessionExpiredEvent));
  }
  if (!response.ok) throw new ApiError(response.status);
  return response;
}

export function requestPortalResponse(path: string, options: RequestInit = {}): Promise<Response> {
  return fetchPortal(path, options, true);
}

async function request(path: string, options: RequestInit = {}) {
  const response = await requestPortalResponse(path, options);
  return response.status === 204 ? undefined : response.json();
}



async function list<T>(path: string, options?: RequestInit): Promise<T[]> {

  const rows: Record<string, unknown>[] = await request(path, options);

  return rows.map((row) => fromSnake<T>(row));

}



export interface UserEditorData {

  locales: { id_local: number; nombre: string }[];

  vistas: { id_vista: number; codigo: string; nombre: string }[];

  accesos: { id_local: number; id_vistas: number[] }[];

  usuario: { id_usuario: string; id_rol: number; nombre_completo: string; nombre_usuario: string; correo: string | null; estado: string } | null;

}

export interface FilterMetadata {
  vista: string;
  clientes: { id: number; id_cliente: string; nombre: string; numero_documento?: string | null }[];
  locaciones: { id_local: number; id_cliente: string; nombre: string }[];
  maquinas: { id: string; id_local: number; codigo: string; nombre: string; id_maquina: number; unidad: string; alias: string | null; modelo: string | null; capacidad_carga: number | null; pasajeros: number | null; edad: number | null; marca: string | null; tipo_maquina: string | null; latitud_instalacion_maquina: number | null; longitud_instalacion_maquina: number | null; anio_instalacion: number | null; estado_maquina: string | null; ultimo_mantenimiento?: string | null }[];
  estados: string[];
  anios: number[];
  meses: number[];
  seleccion_inicial: { locaciones: number[]; maquinas: string[]; anios: number[]; meses: number[]; estados: string[] };
  disponibilidad: { maquinas: boolean; estados: boolean; periodos: boolean };
  contenido_disponible: boolean;
}

export interface Page<T> {
  items: T[];
  total: number;
  limit: number;
  offset: number;
}

export interface PreventiveRecord {
  id_mantenimiento: number;
  numero_registro: number;
  nro_tarea: number | null;
  unidad: string;
  id_maquina: number;
  maquina_pk: number;
  maquina: string;
  id_local: number;
  local: string;
  id_cliente: string;
  cliente_id: number;
  cliente: string;
  id_contrato: string | null;
  tipo_mantenimiento: string | null;
  id_estado_mantenimiento: number | null;
  estado: string | null;
  tecnico: string | null;
  supervisor: string | null;
  fecha_creacion: string;
  fecha_emision: string | null;
  fecha_llegada: string | null;
  fecha_salida: string | null;
  fecha_prog_inicio: string | null;
  fecha_prog_fin: string | null;
  fecha_periodo: string;
  origen_fecha_periodo: 'programada' | 'creacion';
  servicio: string | null;
  observacion: string | null;
}
export interface PreventiveSummary {
  total: number;
  no_anulados: number;
  anulados: number;
  cumplimiento: number | null;
  por_estado: { id_estado_mantenimiento: number; estado: string; total: number }[];
  por_mes: { periodo: string; total: number; completos: number; anulados: number }[];
}
export interface PreventiveQuery {
  cliente_ids?: number[];
  local_ids?: number[];
  maquina_ids?: number[];
  periodos?: string[];
  years?: number[];
  estados?: string[];
  unidad?: string;
  q?: string;
  numero_registro?: string;
  nro_tarea?: string;
  servicio?: string;
  tecnico?: string;
  supervisor?: string;
  fecha_desde?: string;
  fecha_hasta?: string;
  sort_by?: string;
  sort_order?: 'asc' | 'desc';
  limit?: number;
  offset?: number;
}
export function preventiveParams(query: PreventiveQuery) {
  const params = new URLSearchParams();
  for (const key of ['cliente_ids', 'local_ids', 'maquina_ids', 'periodos', 'years', 'estados'] as const)
    for (const value of query[key] ?? []) params.append(key, String(value));
  for (const key of ['unidad', 'q', 'numero_registro', 'nro_tarea', 'servicio', 'tecnico', 'supervisor', 'fecha_desde', 'fecha_hasta', 'sort_by', 'sort_order', 'limit', 'offset'] as const) {
    const value = query[key];
    if (value !== undefined && value !== '') params.set(key, String(value));
  }
  return params.toString();
}

const filterCache = new Map<string, { expires: number; value: FilterMetadata }>();
const filterPending = new Map<string, Promise<FilterMetadata>>();
let filterCacheGeneration = 0;
export function clearFilterMetadataCache() { filterCacheGeneration += 1; filterCache.clear(); filterPending.clear(); }

export function resetPortalSession() {
  sessionRequests.abort();
  sessionRequests = new AbortController();
  clearFilterMetadataCache();
}


export const portalRepository = {
  obtenerFiltros: (view: string, clienteId?: number, clientsOnly = false): Promise<FilterMetadata> => {
    const params = new URLSearchParams({ view });
    if (clienteId !== undefined) params.set('cliente_id', String(clienteId));
    if (clientsOnly) params.set("solo_clientes", "true");
    const path = params.toString();
    const key = path;
    const cacheable = view !== 'maquina';
    const cached = cacheable ? filterCache.get(key) : undefined;
    if (cached && cached.expires > Date.now()) return Promise.resolve(cached.value);
    const pending = filterPending.get(key);
    if (pending) return pending;
    const generation = filterCacheGeneration;
    const requestPromise = request(`/filters?${path}`).then((value: FilterMetadata) => {
      if (cacheable && generation === filterCacheGeneration) filterCache.set(key, { value, expires: Date.now() + 60_000 });
      return value;
    }).finally(() => { if (filterPending.get(key) === requestPromise) filterPending.delete(key); });
    filterPending.set(key, requestPromise);
    return requestPromise;
  },

  cargarPanelEmergencias: async (query: string, signal: AbortSignal) => {
    await Promise.resolve();
    signal.throwIfAborted();
    const dashboard: {
      cliente_id: number | null;
      filtros: FilterMetadata;
      pagina: Page<EmergencyRow>;
      metricas: EmergencyMetrics;
    } = await request(`/emergencies/dashboard?${query}`, { signal });
    const items = [...dashboard.pagina.items];
    const params = new URLSearchParams(query);
    if (dashboard.cliente_id !== null) params.set('cliente_id', String(dashboard.cliente_id));
    params.set('limit', String(dashboard.pagina.limit));
    let page = dashboard.pagina;
    while (page.items.length && items.length < page.total) {
      params.set('offset', String(items.length));
      page = await request(`/emergencies/page?${params}`, { signal });
      items.push(...page.items);
    }
    return { cliente_id: dashboard.cliente_id, filtros: dashboard.filtros, metricas: dashboard.metricas, llamadas: items.map(emergencyFromApi) };
  },

  resumirEmergencias: async (query: string, signal: AbortSignal): Promise<EmergencyMetrics> =>
    request(`/emergencies/summary?${query}`, { signal }),

  cargarResumen: async (query: string, signal: AbortSignal): Promise<OverviewWithFilters> => {
    // Let React clean up the first StrictMode effect before starting the request.
    await Promise.resolve();
    signal.throwIfAborted();
    return request(`/overview?${query}`, { signal });
  },

  paginarCorrectivos: async (query: CorrectiveQuery, signal?: AbortSignal) =>
    request(`/corrective_maintenance/page?${correctiveParams(query)}`, { signal }) as Promise<Page<CorrectiveRecord>>,
  cargarPanelCorrectivos: async (query: string, signal: AbortSignal): Promise<{
    cliente_id: number | null;
    filtros: FilterMetadata;
    pagina: Page<CorrectiveRecord>;
    resumen: CorrectiveSummary;
  }> => {
    await Promise.resolve();
    signal.throwIfAborted();
    return request(`/corrective_maintenance/dashboard?${query}`, { signal });
  },

  cargarPanelPreventivos: async (query: string, signal: AbortSignal): Promise<{
    cliente_id: number | null;
    filtros: FilterMetadata;
    pagina: Page<PreventiveRecord>;
    resumen: PreventiveSummary;
  }> => {
    await Promise.resolve();
    signal.throwIfAborted();
    return request(`/preventive_maintenance/dashboard?${query}`, { signal });
  },

  paginarPreventivos: async (query: PreventiveQuery, signal?: AbortSignal) =>
    request(`/preventive_maintenance/page?${preventiveParams(query)}`, { signal }) as Promise<Page<PreventiveRecord>>,

  listarClientes: async (): Promise<Cliente[]> => {

    const [clients, locals]: [

      ApiClient[],

      { id_cliente: string; eliminado: boolean; nombre: string }[],

    ] = await Promise.all([request('/clients'), request('/locals')]);

    return clients

      .filter((client) => !client.eliminado && client.estado?.trim().toLowerCase() === 'activo')

      .map((client) =>

        clientFromApi(

          client,

          locals

            .filter((local) => local.id_cliente === client.id_cliente && !local.eliminado)

            .map((local) => local.nombre),

        ),

      );

  },

  paginarClientes: async (query: ClientQuery, signal?: AbortSignal): Promise<ClientPage> => {

    const page: { items: ApiClient[]; total: number; limit: number; offset: number } =

      await request(clientPagePath(query), { signal });

    return { ...page, items: page.items.map((client) => clientFromApi(client)) };

  },

  paginarClientesUsuarios: async (query: ClientQuery, signal?: AbortSignal): Promise<ClientPage> => {

    const params = new URLSearchParams({ q: query.query ?? '', limit: String(query.limit), offset: String(query.offset) });

    const page: { items: ApiClient[]; total: number; limit: number; offset: number } = await request(`/clients/user-options?${params}`, { signal });

    return { ...page, items: page.items.map((row) => clientFromApi({ ...row, estado: 'ACTIVO', eliminado: false })) };

  },

  obtenerCliente: async (id: string, signal?: AbortSignal): Promise<Cliente> => {

    const client: ApiClient = await request(`/clients/${encodeURIComponent(id)}`, { signal });

    return clientFromApi(client);

  },

  listarSedesCliente: async (

    codigoCliente: string | null | undefined,

    signal?: AbortSignal,

  ): Promise<string[]> => {

    if (!codigoCliente?.trim()) throw new Error('El cliente no tiene código registrado.');

    const locals: { id_cliente: string; nombre: string; eliminado: boolean }[] = await request(

      `/locals?client_id=${encodeURIComponent(codigoCliente)}`,

      { signal },

    );

    return locals

      .filter((local) => local.id_cliente === codigoCliente && !local.eliminado)

      .map((local) => local.nombre);

  },

  listarUsuarios: async (): Promise<UsuarioPortal[]> => {

    const [users, assignments, locals, accesses, views, roles, clients] = await Promise.all([

      request('/users'),

      request('/user-clients'),

      request('/locals'),

      request('/view-accesses'),

      request('/views'),

      request('/roles'),

      request('/clients'),

    ]);

    return usersFromApi(users, assignments, locals, accesses, views, roles, clients);

  },

  listarUsuariosCliente: async (clientId: string, signal?: AbortSignal): Promise<UsuarioPortal[]> => {

    const rows: { id_usuario: string; id_rol: number; nombre_completo: string; nombre_usuario: string; correo: string | null; estado: string; codigo_rol: string; locaciones: string[] }[] = await request(`/clients/${encodeURIComponent(clientId)}/users`, { signal });

    return rows.map((row) => ({ id: row.id_usuario, idRol: row.id_rol, nombre: row.nombre_completo, correo: row.correo ?? '', nombreUsuario: row.nombre_usuario, rol: 'Cliente', rolCliente: row.codigo_rol === 'admin' ? 'Administrador' : 'Responsable de sede', idCliente: clientId, activo: row.estado === 'activo', locaciones: row.locaciones }));

  },

  listarRolesCliente: async (): Promise<RolCliente[]> => {

    const roles = await list<RolCliente>('/roles');

    return roles.filter(

      (role) => !role.eliminado && (role.codigo === 'admin' || role.codigo === 'cliente'),

    );

  },

  obtenerFichaMaquina: async (id: string, signal?: AbortSignal): Promise<MachineDetail> => {
    const row: ApiMachineDetail = await request(`/machines/${encodeURIComponent(id)}`, { signal });
    return {
      id: String(row.id), marca: row.marca ?? '', modelo: row.modelo ?? '',
      capacidadKg: row.capacidad_carga ?? undefined, capacidadPersonas: row.pasajeros ?? undefined,
      categoria: row.tipo_maquina ?? undefined, edad: row.edad ?? undefined,
      anioInstalacion: row.anio_instalacion ?? undefined,
      tecnico: row.tecnico ?? undefined, supervisor: row.supervisor ?? undefined,
      ultimoMantenimiento: row.ultimo_mantenimiento ?? '',
      ...(row.estado_maquina !== undefined && { estado: machineStatus(row.estado_maquina) as Maquina['estado'] }),
      historial: row.historial.map((item) => ({
        key: `${item.tipo.toLowerCase()}:${item.id_mantenimiento}`,
        id: item.nro_tarea_of != null ? String(item.nro_tarea_of) : '—', fecha: item.fecha, tipo: item.tipo,
        detalle: item.detalle, estado: item.estado ?? 'Sin estado',
        tecnico: item.tecnico ?? '', supervisor: item.supervisor ?? '',
      })),
    };
  },

  listarMantenimientosCorrectivos: (signal?: AbortSignal) =>
    list<MantenimientoCorrectivo>('/corrective_maintenance', { signal }),

  guardarCliente: async (client: Cliente): Promise<Cliente> => {

    const saved: ApiClient = await request(`/clients/${encodeURIComponent(client.id)}`, {

      method: 'PATCH',

      body: JSON.stringify({ estado: client.activo ? 'ACTIVO' : 'INACTIVO' }),

    });
    clearFilterMetadataCache();

    return clientFromApi(saved, client.locaciones);

  },

  obtenerEditorUsuario: async (clientId: string, userId?: string, signal?: AbortSignal): Promise<UserEditorData> =>

    request(`/clients/${encodeURIComponent(clientId)}/user-editor${userId ? `?user_id=${encodeURIComponent(userId)}` : ''}`, { signal }),

  guardarUsuario: async (user: UsuarioPortal, editor: UserEditorData, password?: string): Promise<void> => {
    clearFilterMetadataCache();

    const accesos = user.locaciones.map((localId) => {

      const local = editor.locales.find((item) => String(item.id_local) === localId);

      if (!local) throw new Error('Locación no disponible');

      return { id_local: local.id_local, id_vistas: (user.vistasPorLocacion?.[localId] ?? []).map((code) => {

        const view = editor.vistas.find((item) => item.codigo === code);

        if (!view) throw new Error('Vista no disponible');

        return view.id_vista;

      }) };

    });

    const payload = { id_rol: user.idRol, nombre_completo: `${user.nombre} ${user.apellido ?? ''}`.trim(), nombre_usuario: user.nombreUsuario, correo: user.correo, contrasena: password || undefined, id_cliente: Number(user.idCliente), estado: user.activo ? 'activo' : 'inactivo', accesos };

    if (user.id) {

      await request(`/clients/${encodeURIComponent(user.idCliente)}/users/${encodeURIComponent(user.id)}`, { method: 'PUT', body: JSON.stringify({ ...payload, id_usuario: user.id, estado: user.activo ? 'activo' : 'inactivo', eliminado: false }) });

    } else {

      await request('/users/client', { method: 'POST', body: JSON.stringify(payload) });

    }

  },

};



export async function loginWithApi(username: string, password: string, clientCode: string) {
  const response = await fetchPortal('/auth/login', {
    method: 'POST',
    body: JSON.stringify({ nombre_usuario: username, contrasena: password, codigo_cliente: clientCode }),
  }, false);
  const session = sessionFromApi(await response.json());
  resetPortalSession();
  return session;
}

export async function restoreApiSession(signal?: AbortSignal) {
  try {
    const response = await fetchPortal('/auth/session', { signal }, false);
    return sessionFromApi(await response.json());
  } catch (error) {
    if (error instanceof ApiError && error.status === 401) return null;
    throw error;
  }
}

export async function logoutFromApi() {
  resetPortalSession();
  await fetchPortal('/auth/session', { method: 'DELETE' }, false);
}

export async function recordPortalInteraction(signal: AbortSignal) {
  await requestPortalResponse('/auth/interaction', { method: 'POST', signal });
}
