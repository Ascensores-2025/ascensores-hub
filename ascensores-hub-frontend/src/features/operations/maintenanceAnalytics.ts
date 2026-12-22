import { matchesPeriod } from '../../utils/periodFilters';
import type { MantenimientoPreventivo } from '../../types/modelosDominio';
import type { FiltrosPanel } from '../../hooks/useDashboardFilters';

function matchesContext(row: MantenimientoPreventivo, filters: FiltrosPanel) {
  const query = filters.busqueda.trim().toLocaleLowerCase('es');
  const matches = (selection: string | string[], value: string) =>
    !selection ||
    (Array.isArray(selection)
      ? !selection.length || selection.includes(value)
      : selection === value);
  return (
    (!filters.idCliente || row.idCliente === filters.idCliente) &&
    matches(filters.locacion, row.locacion) &&
    (!query || `${row.id} ${row.idMaquina} ${row.locacion}`.toLocaleLowerCase('es').includes(query))
  );
}
export function pendingByLocation(records: MantenimientoPreventivo[], filters: FiltrosPanel) {
  const counts = new Map<string, number>();
  for (const row of records) {
    if (
      row.estado !== 'Pendiente' ||
      !matchesContext(row, filters) ||
      !matchesPeriod(row.fecha, filters.mes)
    )
      continue;
    counts.set(row.locacion, (counts.get(row.locacion) ?? 0) + 1);
  }
  return [...counts]
    .map(([name, value]) => ({ name, value }))
    .sort((a, b) => b.value - a.value || a.name.localeCompare(b.name, 'es'));
}
export function preventiveIndicatorRows(records: MantenimientoPreventivo[], filters: FiltrosPanel) {
  const context = { ...filters, busqueda: '' };
  return records.filter((row) => matchesContext(row, context) && matchesPeriod(row.fecha, filters.mes));
}
const monthLabels = [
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
export function monthlyCompletion(
  records: MantenimientoPreventivo[],
  filters: FiltrosPanel,
  year: number,
) {
  const context = records.filter(
    (row) => matchesContext(row, filters) && row.fecha.startsWith(`${year}-`),
  );
  return monthLabels.map((label, index) => {
    const period = `${year}-${String(index + 1).padStart(2, '0')}`;
    const monthRows = context.filter((row) => row.fecha.slice(0, 7) === period);
    const completed = monthRows.filter((row) => row.estado === 'Completado').length;
    return {
      label,
      period,
      total: monthRows.length,
      completed,
      percentage: monthRows.length ? Math.round((completed / monthRows.length) * 1000) / 10 : null,
    };
  });
}
