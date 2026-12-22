import type { Llamada } from '../../../types/modelosDominio';
import { emergencyStatus } from '../../../utils/emergencyStatus';

export interface FiltrosLlamadas {
  anio: number | number[];
  mes: number | number[];
  dia: number | number[] | null;
  idCliente: string;
  locacion: string | string[];
  idMaquina: string | string[];
  estadoOperativo: string | string[];
  tipo: string | string[];
  grupo: string | string[];
  subgrupo: string | string[];
  elementoUtilizado: string | string[];
  busqueda: string;
}
export type FiltrosSeleccionLlamadas = {
  [K in keyof FiltrosLlamadas]: K extends 'busqueda' | 'idCliente'
    ? string
    : K extends 'anio' | 'mes' | 'dia'
      ? number[]
      : string[];
};

export function pendingOverviewFilters(state: unknown, currentYear: number, currentMonth: number) {
  if (!state || typeof state !== 'object' || !('estado' in state) || state.estado !== 'Pendiente') return null;
  const { idCliente, locaciones, periodo } = state as Record<string, unknown>;
  const match = typeof periodo === 'string' ? /^(19\d{2}|2[01]\d{2}|2200)-(0[1-9]|1[0-2])$/.exec(periodo) : null;
  return {
    idCliente: typeof idCliente === 'string' && /^[1-9]\d*$/.test(idCliente) ? idCliente : '',
    locacion: Array.isArray(locaciones)
      ? locaciones.filter((id): id is string => typeof id === 'string' && /^[1-9]\d*$/.test(id))
      : [],
    anio: [match ? Number(match[1]) : currentYear],
    mes: [match ? Number(match[2]) : currentMonth],
    estadoOperativo: ['Pendiente'],
  };
}

export function matchesSelection<T extends string | number>(selection: T | T[] | null, value: T) {
  return Array.isArray(selection)
    ? selection.length === 0 || selection.includes(value)
    : selection === null || selection === '' || selection === value;
}
const monthNames = [
  'Ene',
  'Feb',
  'Mar',
  'Abr',
  'May',
  'Jun',
  'Jul',
  'Ago',
  'Sep',
  'Oct',
  'Nov',
  'Dic',
];
const normalize = (value: string) =>
  value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLocaleLowerCase('es');
// ISO fixtures conservan su fecha local de Lima: no convertir al huso horario del navegador.
function period(record: Llamada) {
  return {
    year: Number(record.fecha.slice(0, 4)),
    month: Number(record.fecha.slice(5, 7)),
    day: Number(record.fecha.slice(8, 10)),
  };
}
export function filterEmergencies(
  records: Llamada[],
  filters: FiltrosLlamadas,
  options: { ignoreDay?: boolean; ignorePeriod?: boolean } = {},
): Llamada[] {
  const search = normalize(filters.busqueda.trim());
  return records.filter((record) => {
    const date = period(record);
    if (
      !options.ignorePeriod &&
      (!matchesSelection(filters.anio, date.year) ||
        !matchesSelection(filters.mes, date.month) ||
        (!options.ignoreDay && !matchesSelection(filters.dia, date.day)))
    )
      return false;
    if (filters.idCliente && record.idCliente !== filters.idCliente) return false;
    if (!matchesSelection(filters.locacion, record.idLocal ?? record.locacion)) return false;
    if (!matchesSelection(filters.idMaquina, record.idMaquina)) return false;
    if (!matchesSelection(filters.estadoOperativo, emergencyStatus(record))) return false;
    if (!matchesSelection(filters.tipo, record.tipo)) return false;
    if (!matchesSelection(filters.grupo, record.grupo)) return false;
    if (!matchesSelection(filters.subgrupo, record.subgrupo)) return false;
    if (!matchesSelection(filters.elementoUtilizado, record.elementoUtilizado)) return false;
    return (
      !search ||
      normalize(
        [
          record.ticket === undefined ? record.id : record.ticket,
          record.reclamo,
          record.idMaquina,
          record.locacion,
          record.tipo,
          record.grupo,
          record.subgrupo,
          record.elementoUtilizado,
          record.observacion,
          record.estado,
          emergencyStatus(record),
        ].join(' '),
      ).includes(search)
    );
  });
}
export function countBy(
  records: Llamada[],
  key: 'tipo' | 'grupo' | 'subgrupo' | 'elementoUtilizado' | 'idMaquina',
): { name: string; value: number }[] {
  const counts = new Map<string, number>();
  for (const record of records) counts.set(record[key], (counts.get(record[key]) ?? 0) + 1);
  return Array.from(counts, ([name, value]) => ({ name, value })).sort(
    (a, b) => b.value - a.value || a.name.localeCompare(b.name, 'es'),
  );
}
export function dailyCounts(
  records: Llamada[],
  year: number | number[],
  month: number | number[],
): { day: number; count: number }[] {
  const selectedYears = Array.isArray(year) ? year : [year];
  const selectedMonths = Array.isArray(month) ? month : [month];
  const length =
    selectedYears.length && selectedMonths.length
      ? Math.max(
          ...selectedYears.flatMap((y) =>
            selectedMonths.map((m) => new Date(Date.UTC(y, m, 0)).getUTCDate()),
          ),
        )
      : 31;
  const result = Array.from({ length }, (_, i) => ({ day: i + 1, count: 0 }));
  for (const record of records) {
    const date = period(record);
    if (
      matchesSelection(year, date.year) &&
      matchesSelection(month, date.month) &&
      result[date.day - 1]
    )
      result[date.day - 1]!.count += 1;
  }
  return result;
}
export function yearlyCounts(records: Llamada[]): { day: number; count: number }[] {
  // Comparte el formato del gráfico temporal; cada posición representa un año.
  const counts = new Map<number, number>();
  for (const record of records) {
    const { year } = period(record);
    counts.set(year, (counts.get(year) ?? 0) + 1);
  }
  return [...counts].sort(([a], [b]) => a - b).map(([day, count]) => ({ day, count }));
}
export function monthlyComparison(
  records: Llamada[],
  year: number,
): { month: string; current: number; previous: number }[] {
  const result = monthNames.map((month) => ({ month, current: 0, previous: 0 }));
  for (const record of records) {
    const date = period(record);
    const item = result[date.month - 1];
    if (!item) continue;
    if (date.year === year) item.current += 1;
    else if (date.year === year - 1) item.previous += 1;
  }
  return result;
}
export function emergencyKpis(records: Llamada[]) {
  return {
    received: records.length,
    attended: records.filter((record) => record.estadoCatalogo === undefined
      ? emergencyStatus(record) !== 'Pendiente'
      : [2, 3, 4].includes(record.idEstadoMantenimiento ?? 0)).length,
    affected: new Set(records.map((record) => record.idMaquina)).size,
    inoperative: new Set(
      records
        .filter((record) => emergencyStatus(record) === 'Parado')
        .map((record) => record.idMaquina),
    ).size,
    open: records.filter((record) => emergencyStatus(record) === 'Pendiente').length,
  };
}

export function concurrentMachines(records: Llamada[]) {
  return countBy(records, 'idMaquina').filter((machine) => machine.value >= 2);
}

export function monthlySeries(
  records: Llamada[],
  years: number[],
  months: number[] = [],
  days: number[] = [],
) {
  return monthNames.map((month, index) => {
    const point: { month: string; [year: number]: number } = { month };
    for (const year of years) point[year] = 0;
    for (const record of records) {
      const date = period(record);
      if (
        date.month === index + 1 &&
        years.includes(date.year) &&
        matchesSelection(months, date.month) &&
        matchesSelection(days, date.day)
      )
        point[date.year]! += 1;
    }
    return point;
  });
}
