import type {
  Maquina,
  Llamada,
  MantenimientoPreventivo,
  MantenimientoCorrectivo,
} from '../../../types/modelosDominio';

import { emergencyStatus } from '../../../utils/emergencyStatus';
import type { PreventiveRecord } from '../../../api/portalRepository';

export type TipoServicioEquipo = 'Preventivo' | 'Correctivo' | 'Emergencia';
export interface ActividadEquipo {
  key: string;
  /** Número original del servicio; se conserva sin renumerar ni añadir prefijos. */
  id: string;
  fecha: string;
  tipo: TipoServicioEquipo;
  detalle: string;
  estado: string;
  tecnico: string;
  supervisor: string;
}
export function equipmentHistory(
  equipo: Maquina,
  llamadas: Llamada[],
  preventivos: (MantenimientoPreventivo | PreventiveRecord)[],
  correctivos: MantenimientoCorrectivo[],
): ActividadEquipo[] {
  const belongs = (row: { idMaquina: string; idCliente: string }) =>
    row.idMaquina === equipo.id && row.idCliente === equipo.idCliente;
  return [
    ...llamadas
      .filter(belongs)
      .map((row): ActividadEquipo => ({
        key: `emergencia:${row.id}`,
        id: row.id,
        fecha: row.fecha,
        tipo: 'Emergencia',
        detalle: row.observacion || row.tipo,
        estado: emergencyStatus(row),
        tecnico: '',
        supervisor: '',
      })),
    ...preventivos
      .filter((row) => 'numero_registro' in row
        ? String(row.maquina_pk) === equipo.id && String(row.cliente_id) === equipo.idCliente
        : belongs(row))
      .map((row): ActividadEquipo => 'numero_registro' in row ? ({
        key: `preventivo:${row.id_mantenimiento}`,
        id: row.nro_tarea != null ? String(row.nro_tarea) : '—',
        fecha: row.fecha_periodo,
        tipo: 'Preventivo',
        detalle: row.servicio || row.tipo_mantenimiento || 'Mantenimiento preventivo',
        estado: row.estado ?? 'Sin estado',
        tecnico: row.tecnico ?? '',
        supervisor: row.supervisor ?? '',
      }) : ({
        key: `preventivo:${row.id}`,
        id: row.id,
        fecha: row.fecha,
        tipo: 'Preventivo',
        detalle: row.servicio || 'Mantenimiento preventivo',
        estado: row.estado,
        tecnico: row.tecnico,
        supervisor: row.supervisor || '',
      })),
    ...correctivos
      .filter(belongs)
      .map((row): ActividadEquipo => ({
        key: `correctivo:${row.id}`,
        id: row.id,
        fecha: row.fecha,
        tipo: 'Correctivo',
        detalle: row.descripcion,
        estado: row.estado,
        tecnico: row.tecnico,
        supervisor: row.supervisor || '',
      })),
  ].sort((a, b) => b.fecha.localeCompare(a.fecha) || a.key.localeCompare(b.key));
}

export function equipmentAge(installed: string | undefined, today: string, _age?: number, installedYear?: number): string {
  const year = installedYear || (installed && /^\d{4}-\d{2}-\d{2}$/.test(installed) ? Number(installed.slice(0, 4)) : 0);
  if (!year) return 'No registrado';
  const years = Number(today.slice(0, 4)) - year;
  return years < 0 ? 'Pendiente de instalación' : `${years} ${years === 1 ? 'año' : 'años'}`;
}
