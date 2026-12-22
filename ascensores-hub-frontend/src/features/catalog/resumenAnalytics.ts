import type { Overview } from '../../api/dashboardContracts';
import { matchesPeriod, selectedPeriods } from '../../utils/periodFilters';
import { emergencyStatus, estadosMaquina } from '../../utils/emergencyStatus';
import { machineStatus } from '../elevators/utils/machineStatus';
import type {
  Llamada,
  Maquina,
  MantenimientoCorrectivo,
  MantenimientoPreventivo,
  Sesion,
} from '../../types/modelosDominio';

export interface DatosResumen {
  maquinas: Maquina[];
  llamadas: Llamada[];
  preventivos: MantenimientoPreventivo[];
  correctivos: MantenimientoCorrectivo[];
}
export interface FiltrosResumen {
  idCliente: string;
  locaciones: string[];
  periodo: string | string[];
}
export interface ActividadResumen {
  id: string;
  referencia: string;
  tipo: 'Emergencia' | 'Preventivo' | 'Correctivo';
  fecha: string;
  idMaquina: string;
  locacion: string;
  estado: string;
}

function estadoParaResumen(estado: string) {
  switch (machineStatus(estado)) {
    case 'Operativo': return 'Operativo';
    case 'Parado / Inoperativo': return 'Parado';
    case 'Provisional': return 'Provisional';
    default: return 'Sin registrar';
  }
}

export function calcularResumen(
  datos: DatosResumen,
  sesion: Sesion,
  filtros: FiltrosResumen,
  hoy: string,
  overview?: Overview | null,
) {
  const cliente = sesion.rol === 'Cliente' ? sesion.idCliente : filtros.idCliente;
  const contexto = (registro: { idCliente: string; locacion: string; idLocal?: string }) =>
    (!cliente || registro.idCliente === cliente) &&
    (!filtros.locaciones.length || filtros.locaciones.includes(registro.idLocal ?? registro.locacion));
  const periodo = (registro: { fecha: string }) => matchesPeriod(registro.fecha, filtros.periodo);
  const maquinas = datos.maquinas.filter(contexto);
  const llamadasContexto = datos.llamadas.filter(contexto);
  const llamadas = llamadasContexto.filter(periodo);
  const preventivos = datos.preventivos.filter(contexto).filter(periodo);
  const correctivos = datos.correctivos.filter(contexto).filter(periodo);
  const equiposClasificados = maquinas.map((equipo) => ({
    ...equipo,
    estadoResumen: estadoParaResumen(equipo.estado),
  }));
  const distribucion = [...estadosMaquina, 'Sin registrar' as const].map((estado) => ({
    estado,
    cantidad: equiposClasificados.filter((equipo) => equipo.estadoResumen === estado).length,
  }));
  const avance = <T extends { estado: string }>(registros: T[]) => {
    const completados = registros.filter((registro) => registro.estado === 'Completado').length;
    return {
      total: registros.length,
      completados,
      pendientes: registros.length - completados,
      porcentaje: registros.length
        ? Math.round((completados / registros.length) * 1000) / 10
        : null,
    };
  };
  const fin = selectedPeriods(filtros.periodo).at(-1) || hoy.slice(0, 7);
  const [anio, mes] = fin.split('-').map(Number);
  const monthTotals = new Map(overview?.evolucion.map((row) => [row.periodo, row.total]));
  const evolucion = Array.from({ length: 12 }, (_, indice) => {
    const fecha = new Date(Date.UTC(anio!, mes! - 12 + indice, 1, 12));
    const clave = fecha.toISOString().slice(0, 7);
    return {
      periodo: clave,
      etiqueta: new Intl.DateTimeFormat('es-PE', {
        month: 'short',
        year: '2-digit',
        timeZone: 'America/Lima',
      }).format(fecha),
      cantidad: overview ? monthTotals.get(clave) ?? 0 : llamadasContexto.filter((registro) => registro.fecha.startsWith(clave)).length,
    };
  });
  const prioridades = equiposClasificados
    .filter((equipo) => equipo.estadoResumen !== 'Operativo')
    .sort(
      (a, b) =>
        Number(b.estadoResumen === 'Parado') - Number(a.estadoResumen === 'Parado') ||
        (a.fechaInicioInoperatividad || '9999').localeCompare(
          b.fechaInicioInoperatividad || '9999',
        ) ||
        a.codigo.localeCompare(b.codigo),
    );
  const actividad: ActividadResumen[] = [
    ...llamadas.map((fila) => ({
      id: `llamada:${fila.id}`,
      referencia: fila.id,
      tipo: 'Emergencia' as const,
      fecha: fila.fecha,
      idMaquina: fila.idMaquina,
      locacion: fila.locacion,
      estado: emergencyStatus(fila),
    })),
    ...preventivos.map((fila) => ({
      id: `preventivo:${fila.id}`,
      referencia: fila.id,
      tipo: 'Preventivo' as const,
      fecha: fila.fecha,
      idMaquina: fila.idMaquina,
      locacion: fila.locacion,
      estado: fila.estado,
    })),
    ...correctivos.map((fila) => ({
      id: `correctivo:${fila.id}`,
      referencia: fila.id,
      tipo: 'Correctivo' as const,
      fecha: fila.fecha,
      idMaquina: fila.idMaquina,
      locacion: fila.locacion,
      estado: fila.estado,
    })),
  ]
    .filter((fila) => fila.fecha.slice(0, 10) <= hoy)
    .sort((a, b) => b.fecha.localeCompare(a.fecha) || a.id.localeCompare(b.id));
  const progress = ({ total, completados }: Overview['preventivos']) => ({
    total, completados, pendientes: total - completados,
    porcentaje: total ? Math.round(completados / total * 1000) / 10 : null,
  });
  const recent = overview?.actividad.map((row) => ({
    id: `${row.tipo}:${row.id}`, referencia: row.id, tipo: row.tipo,
    fecha: row.fecha, idMaquina: row.id_maquina, locacion: row.locacion, estado: row.estado ?? '—',
  })).sort((a, b) => Date.parse(b.fecha) - Date.parse(a.fecha));
  return {
    maquinas,
    llamadas,
    preventivos,
    correctivos,
    distribucion,
    evolucion,
    prioridades,
    actividad: recent ?? actividad,
    totalLlamadas: overview?.llamadas.total ?? llamadas.length,
    avancePreventivo: overview ? progress(overview.preventivos) : avance(preventivos),
    avanceCorrectivo: overview ? progress(overview.correctivos) : avance(correctivos),
    llamadasAbiertas: overview?.llamadas.pendientes ?? llamadas.filter((fila) => emergencyStatus(fila) === 'Pendiente').length,
    llamadasResueltas: llamadas.filter((fila) => fila.estado === 'Resuelta').length,
    ultimaLlamada: overview?.llamadas.ultima ?? llamadas
      .map((fila) => fila.fecha)
      .sort()
      .at(-1),
  };
}
