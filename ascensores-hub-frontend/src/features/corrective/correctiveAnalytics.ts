import type { FiltrosPanel } from '../../hooks/useDashboardFilters';
import type { MantenimientoCorrectivo } from '../../types/modelosDominio';
import { matchesPeriod } from '../../utils/periodFilters';

const months = ['Ene', 'Feb', 'Mar', 'Abr', 'May', 'Jun', 'Jul', 'Ago', 'Sep', 'Oct', 'Nov', 'Dic'];

function inContext(row: MantenimientoCorrectivo, filters: FiltrosPanel) {
  const selected = filters.locacion;
  const locationMatches = Array.isArray(selected)
    ? !selected.length || selected.includes(row.locacion)
    : !selected || selected === row.locacion;
  return (
    (!filters.idCliente || row.idCliente === filters.idCliente) &&
    locationMatches
  );
}

export function correctiveIndicatorRows(rows: MantenimientoCorrectivo[], filters: FiltrosPanel) {
  return rows.filter((row) => inContext(row, filters) && matchesPeriod(row.fecha, filters.mes));
}

export function correctiveMonthlyCounts(
  rows: MantenimientoCorrectivo[],
  filters: FiltrosPanel,
  currentPeriod: string,
) {
  const [year, month] = currentPeriod.split('-').map(Number);
  const contextual = rows.filter((row) => inContext(row, filters));
  return Array.from({ length: 12 }, (_, index) => {
    const date = new Date(Date.UTC(year!, month! - 12 + index, 1));
    const period = date.toISOString().slice(0, 7);
    const current = contextual.filter((row) => row.fecha.startsWith(period));
    const completed = current.filter((row) => row.estado === 'Completado').length;
    return {
      label: `${months[date.getUTCMonth()]} ${String(date.getUTCFullYear()).slice(-2)}`,
      period,
      total: current.length,
      // El monto mensual queda suspendido hasta disponer de importes confiables.
      // amount: current.reduce((sum, row) => sum + row.monto, 0),
      completed,
      remaining: current.length - completed,
    };
  });
}
