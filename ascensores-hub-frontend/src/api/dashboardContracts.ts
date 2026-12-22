import type { Llamada, Maquina } from '../types/modelosDominio';
import { machineStatus } from '../features/elevators/utils/machineStatus';
import type { FilterMetadata } from './portalRepository';

export interface EmergencyRow {
  ticket: string | null;
  estado_catalogo: string | null;
  id_estado_llamada: number | null;
  id_estado_mantenimiento: number | null;
  id: string;
  id_maquina: string;
  id_cliente: string;
  id_local: number;
  permite_exportar: boolean;
  locacion: string;
  fecha: string;
  tipo: string;
  grupo: string;
  subgrupo: string;
  estado: Llamada['estado'];
  minutos: number;
  observacion: string;
  estado_operativo: Llamada['estadoOperativo'];
  elemento_utilizado: string;
  codigo_maquina?: string | null;
  ubicacion_maquina?: string | null;
  reclamo?: string | null;
  mecanico_emergencia?: string | null;
  tipo_reclamo_final?: Llamada['tipoReclamoFinal'] | null;
}

export function emergencyFromApi(row: EmergencyRow): Llamada {
  return {
    id: row.id, ticket: row.ticket, estadoCatalogo: row.estado_catalogo,
    idEstadoMantenimiento: row.id_estado_mantenimiento, idMaquina: row.id_maquina, idCliente: row.id_cliente,
    idLocal: String(row.id_local), locacion: row.locacion, permiteExportar: row.permite_exportar, fecha: row.fecha, tipo: row.tipo,
    grupo: row.grupo, subgrupo: row.subgrupo, estado: row.estado,
    minutos: row.minutos, observacion: row.observacion, estadoOperativo: row.estado_operativo,
    elementoUtilizado: row.elemento_utilizado, codigoMaquina: row.codigo_maquina ?? undefined,
    ubicacionMaquina: row.ubicacion_maquina ?? undefined, reclamo: row.reclamo ?? undefined,
    mecanicoEmergencia: row.mecanico_emergencia ?? undefined,
    tipoReclamoFinal: row.tipo_reclamo_final ?? undefined,
  };
}

export function machinesFromFilters(metadata: FilterMetadata | null): Maquina[] {
  const locations = new Map(metadata?.locaciones.map((local) => [local.id_local, local]));
  const clients = new Map(metadata?.clientes.map((client) => [client.id_cliente, String(client.id)]));
  return (metadata?.maquinas ?? []).map((machine) => {
    const local = locations.get(machine.id_local);
    return {
      id: machine.id, codigo: machine.codigo, nombre: machine.nombre,
      marca: machine.marca ?? '', modelo: machine.modelo ?? '',
      capacidadKg: machine.capacidad_carga ?? undefined, capacidadPersonas: machine.pasajeros ?? undefined,
      categoria: machine.tipo_maquina ?? undefined, edad: machine.edad ?? undefined,
      anioInstalacion: machine.anio_instalacion ?? undefined,
      idLocal: String(machine.id_local), locacion: local?.nombre ?? '',
      idCliente: clients.get(local?.id_cliente ?? '') ?? '',
      estado: machineStatus(machine.estado_maquina) as Maquina['estado'],
      ultimoMantenimiento: machine.ultimo_mantenimiento ?? '',
    };
  });
}

export interface Overview {
  llamadas: { total: number; pendientes: number; ultima: string | null };
  evolucion: { periodo: string; total: number }[];
  preventivos: { total: number; completados: number };
  correctivos: { total: number; completados: number };
  actividad: {
    id: string; tipo: 'Emergencia' | 'Preventivo' | 'Correctivo';
    fecha: string; id_maquina: string; locacion: string; estado: string | null;
  }[];
}

export interface OverviewWithFilters extends Overview {
  cliente_id: number | null;
  filtros: FilterMetadata;
}

export interface EmergencyMetrics {
  totals: { received: number; attended: number; open: number; inoperative: number };
  daily: { day: number; count: number }[];
  tipo: { name: string; value: number; label: string }[];
  grupo: { name: string; value: number }[];
  subgrupo: { name: string; value: number }[];
  elemento_utilizado: { name: string; value: number }[];
}
