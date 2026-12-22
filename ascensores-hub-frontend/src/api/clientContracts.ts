import type { Cliente } from '../types/modelosDominio';

export interface ApiClient {
  id: number;
  razon_social: string;
  numero_documento: string;
  estado: string | null;
  eliminado: boolean;
  id_cliente?: string | null;
  clase_cliente?: string | null;
  documento?: string | null;
  contacto?: string | null;
  correo_contacto?: string | null;
  telefono_contacto?: string | null;
  edificio?: string | null;
  direccion?: string | null;
  distrito?: string | null;
  provincia?: string | null;
  departamento?: string | null;
  grupo_especial?: string | null;
  linea_negocio?: string | null;
  tipo_contrato?: string | null;
  vendedor?: string | null;
  fecha_creacion?: string | null;
  fecha_actualizacion?: string | null;
  fecha_eliminacion?: string | null;
  id_usuario_creacion?: string | null;
  id_usuario_actualizacion?: string | null;
  id_usuario_eliminacion?: string | null;
}

export interface ClientPage {
  items: Cliente[];
  total: number;
  limit: number;
  offset: number;
}

export interface ClientQuery {
  limit: number;
  offset: number;
  query?: string;
  activeOnly?: boolean;
}

export function clientFromApi(client: ApiClient, locaciones: string[] = []): Cliente {
  return {
    id: String(client.id),
    nombre: nullableText(client.razon_social) ?? 'Nombre no registrado',
    ruc: nullableText(client.numero_documento) ?? '',
    activo: client.estado?.trim().toLowerCase() === 'activo',
    locaciones,
    codigoCliente: nullableText(client.id_cliente),
    claseCliente: nullableText(client.clase_cliente),
    documento: nullableText(client.documento),
    contacto: nullableText(client.contacto),
    correoContacto: nullableText(client.correo_contacto),
    telefonoContacto: nullableText(client.telefono_contacto),
    edificio: nullableText(client.edificio),
    direccion: nullableText(client.direccion),
    distrito: nullableText(client.distrito),
    provincia: nullableText(client.provincia),
    departamento: nullableText(client.departamento),
    estado: nullableText(client.estado),
    grupoEspecial: nullableText(client.grupo_especial),
    lineaNegocio: nullableText(client.linea_negocio),
    tipoContrato: nullableText(client.tipo_contrato),
    vendedor: nullableText(client.vendedor),
    eliminado: client.eliminado,
    fechaCreacion: nullableText(client.fecha_creacion),
    fechaActualizacion: nullableText(client.fecha_actualizacion),
    fechaEliminacion: nullableText(client.fecha_eliminacion),
    idUsuarioCreacion: nullableText(client.id_usuario_creacion),
    idUsuarioActualizacion: nullableText(client.id_usuario_actualizacion),
    idUsuarioEliminacion: nullableText(client.id_usuario_eliminacion),
  };
}

function nullableText(value: string | null | undefined): string | null {
  return value?.trim() || null;
}

export function clientFieldValue(value: string | null | undefined): string {
  return nullableText(value) ?? 'No registrado';
}

export function clientOptionLabel(client: Cliente): string {
  return `${client.nombre} · RUC ${nullableText(client.ruc) ?? 'no registrado'}`;
}

export function clientSelectOptions(clients: Cliente[]) {
  return clients
    .filter((client) => client.activo)
    .map((client) => ({ value: client.id, label: clientOptionLabel(client) }));
}

export function clientStatusLabel(client: Cliente): string {
  if (!nullableText(client.estado)) return 'Sin estado';
  return client.activo
    ? 'Activo'
    : client.estado?.trim().toLowerCase() === 'inactivo'
      ? 'Inactivo'
      : client.estado!.trim();
}

export function clientPagePath({ limit, offset, query = '', activeOnly }: ClientQuery): string {
  const params = new URLSearchParams({ limit: String(limit), offset: String(offset) });
  if (query.trim()) params.set('q', query.trim());
  return `/clients/${activeOnly ? 'options' : query.trim() ? 'search' : 'page'}?${params}`;
}
