export interface CorrectiveRecord {
  id_mantenimiento: number;
  numero_registro: number;
  nro_tarea: number | null;
  tipo_correctivo: string | null;
  id_solicitud: number | null;
  numero_solicitud: string | null;
  fecha_autorizacion: string | null;
  unidad: string | null;
  maquina_pk: number;
  id_maquina: number;
  maquina: string | null;
  id_local: number;
  local: string | null;
  distrito: string | null;
  cliente_id: number;
  id_cliente: string;
  cliente: string | null;
  id_contrato: string | null;
  trabajo: string | null;
  observacion: string | null;
  id_estado_mantenimiento: number | null;
  estado: string | null;
  tecnico: string | null;
  supervisor: string | null;
  fecha_creacion: string;
  fecha_llegada: string | null;
  fecha_salida: string | null;
  fecha_periodo: string;
  origen_fecha_periodo: string;
}
export interface CorrectiveQuery {
  cliente_ids?: number[];
  local_ids?: number[];
  maquina_ids?: number[];
  periodos?: string[];
  estados?: string[];
  q?: string;
  numero_registro?: string;
  nro_tarea?: string;
  numero_solicitud?: string;
  trabajo?: string;
  tecnico?: string;
  supervisor?: string;
  fecha_desde?: string;
  fecha_hasta?: string;
  sort_by?: string;
  sort_order?: 'asc' | 'desc';
  limit?: number;
  offset?: number;
}
export interface CorrectiveRequestWork {
  id_mantenimiento: number;
  numero_registro: number;
  nro_tarea: number | null;
  estado: string | null;
  fecha_salida: string | null;
  periodo_finalizacion: string | null;
}

export interface CorrectiveRequestProgress {
  id_solicitud: number;
  numero_solicitud: string;
  unidad: string;
  alias?: string | null;
  estado_solicitud: string;
  moneda: string | null;
  valor_venta: string;
  descripcion: string | null;
  fecha_solicitud: string;
  fecha_autorizacion: string | null;
  total_correctivos: number;
  finalizados_periodo: number;
  trabajos: CorrectiveRequestWork[];
}

export interface CorrectiveQuoteAmount {
  moneda: string | null;
  monto: string;
}

export interface CorrectiveSummary {
  total: number;
  top_maquinas?: (Pick<CorrectiveRecord, 'maquina_pk' | 'id_maquina' | 'unidad' | 'maquina' | 'local'> & {
    total: number;
  })[];
  por_estado: { id_estado_mantenimiento: number; estado: string; total: number }[];
  por_sede: {
    id_local: number;
    local: string;
    total: number;
    por_estado: { id_estado_mantenimiento: number; estado: string; total: number }[];
  }[];
  por_mes: {
    periodo: string;
    total: number;
    cotizaciones?: CorrectiveQuoteAmount[];
  }[];
  solicitudes?: CorrectiveRequestProgress[];
  total_cotizado: CorrectiveQuoteAmount[];
}
export function correctiveParams(query: CorrectiveQuery) {
  const params = new URLSearchParams();
  for (const key of ['cliente_ids', 'local_ids', 'maquina_ids', 'periodos', 'estados'] as const)
    for (const value of query[key] ?? []) params.append(key, String(value));
  for (const key of [
    'q',
    'numero_registro',
    'nro_tarea',
    'numero_solicitud',
    'trabajo',
    'tecnico',
    'supervisor',
    'fecha_desde',
    'fecha_hasta',
    'sort_by',
    'sort_order',
    'limit',
    'offset',
  ] as const) {
    const value = query[key];
    if (value !== undefined && value !== '') params.set(key, String(value));
  }
  return params.toString();
}
export function correctiveCertificate(row: CorrectiveRecord) {
  return {
    id: String(row.numero_registro),
    idMaquina: row.unidad ?? '—',
    idCliente: row.id_cliente,
    locacion: row.local ?? '—',
    distrito: row.distrito ?? '—',
    fecha: row.fecha_llegada ?? '',
    fechaFin: row.fecha_salida ?? undefined,
    descripcion: row.trabajo ?? '—',
    observacion: row.observacion,
    estado: row.estado ?? '—',
    tecnico: row.tecnico ?? '—',
    supervisor: row.supervisor ?? undefined,
    codigoMaquina: row.unidad ?? '—',
    ubicacionMaquina: row.maquina ?? '—',
  };
}
