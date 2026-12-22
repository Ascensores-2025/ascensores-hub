import { selectedPeriods } from '../../utils/periodFilters';
import { EmptyState } from '../../components/feedback/emptyState';
import {
  CartesianGrid,
  Area,
  AreaChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { ChartCard } from '../../components/charts/chartCard';
import { chartAxisTick, chartTokens, chartTooltipStyle } from '../../theme/chartTokens';
import { getStatusToken } from '../../theme/statusTokens';
import type { MantenimientoPreventivo } from '../../types/modelosDominio';
import type { FiltrosPanel } from '../../hooks/useDashboardFilters';
import { monthlyCompletion } from './maintenanceAnalytics';
import type { PreventiveSummary } from '../../api/portalRepository';

type LegacyPreventiveChartProps = {
  records: MantenimientoPreventivo[];
  filters: FiltrosPanel;
  onMonth: (month: string) => void;
};
type ServerPreventiveChartProps = {
  summary: PreventiveSummary;
  currentPeriod: string;
  onMonth: (month: string) => void;
};
export function PreventiveCharts(props: LegacyPreventiveChartProps | ServerPreventiveChartProps) {
  if ('summary' in props) return <ServerPreventiveCharts {...props} />;
  return <LegacyPreventiveCharts {...props} />;
}

function LegacyPreventiveCharts({
  records,
  filters,
  onMonth,
}: LegacyPreventiveChartProps) {
  const latestYear = Math.max(2025, ...records.map((row) => Number(row.fecha.slice(0, 4))));
  const periods = selectedPeriods(filters.mes);
  const years = periods.length
    ? [...new Set(periods.map((period) => Number(period.slice(0, 4))))]
    : [latestYear];
  const year = years.join(', ');
  const monthly = years.flatMap((value) =>
    monthlyCompletion(records, filters, value).map((point) => ({
      ...point,
      label: years.length > 1 ? `${point.label} ${value}` : point.label,
    })),
  );
  const monthsWithData = monthly.filter((point) => point.total > 0);
  return (
    <div className="preventive-charts">
      <ChartCard
        className="chart-period-independent"
              title="Cumplimiento mensual"
        subtitle={`${year} · completados / total por mes de inicio`}
      >
        {monthsWithData.length ? (
          <>
            <div
              className="chart-canvas preventive-completion-chart"
              role="img"
              aria-label={`Porcentaje completado por mes de ${year}`}
            >
              <ResponsiveContainer width="100%" height="100%" minWidth={0}>
                <AreaChart
                  data={monthly}
                  margin={{ top: 12, right: 12, bottom: 0, left: -18 }}
                  accessibilityLayer
                  onClick={(state) => {
                    const point = monthly.find((item) => item.label === state.activeLabel);
                    if (point?.total) onMonth(point.period);
                  }}
                >
                  <defs>
                    <linearGradient id="preventive-trend-fill" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor={getStatusToken('Completado').color} stopOpacity={0.18} />
                      <stop offset="100%" stopColor={getStatusToken('Completado').color} stopOpacity={0.01} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid stroke={chartTokens.grid} strokeDasharray="3 4" vertical={false} />
                  <XAxis
                    dataKey="label"
                    tick={{ ...chartAxisTick, fontSize: 12 }}
                    tickLine={false}
                    axisLine={false}
                    interval="preserveStartEnd"
                  />
                  <YAxis
                    domain={[0, 100]}
                    ticks={[0, 25, 50, 75, 100]}
                    tickFormatter={(value) => `${value}%`}
                    tick={{ ...chartAxisTick, fontSize: 12 }}
                    tickLine={false}
                    axisLine={false}
                  />
                  <Tooltip
                    content={({ active, payload }) => {
                      if (!active || !payload?.length) return null;
                      const point = payload[0]!.payload as (typeof monthly)[number];
                      return (
                        <div className="preventive-completion-tooltip" style={chartTooltipStyle}>
                          <strong>{point.period.split('-').reverse().join('/')}</strong>
                          <span>{point.percentage}% completado</span>
                          <span>
                            {point.completed} de {point.total} mantenimientos
                          </span>
                        </div>
                      );
                    }}
                  />
                  <Area
                    type="monotone"
                    fill="url(#preventive-trend-fill)"
                    dataKey="percentage"
                    name="Completado"
                    stroke={getStatusToken('Completado').color}
                    strokeWidth={2.5}
                    dot={{ r: 4, strokeWidth: 0 }}
                    activeDot={{ r: 6 }}
                    connectNulls={false}
                    isAnimationActive={false}
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
            <table className="chart-sr-only">
              <caption>Cumplimiento mensual de {year}</caption>
              <thead>
                <tr>
                  <th>Mes</th>
                  <th>Completados</th>
                  <th>Total</th>
                  <th>Porcentaje</th>
                </tr>
              </thead>
              <tbody>
                {monthly.map((point) => (
                  <tr key={point.period}>
                    <th>{point.label}</th>
                    <td>{point.completed}</td>
                    <td>{point.total}</td>
                    <td>{point.percentage === null ? 'Sin registros' : `${point.percentage}%`}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </>
        ) : (
          <EmptyState
            chart
            title="Sin datos de cumplimiento"
            description="No hay preventivos que coincidan con los filtros en los últimos 12 meses."
          />
        )}
      </ChartCard>
    </div>
  );
}

function ServerPreventiveCharts({ summary, currentPeriod, onMonth }: ServerPreventiveChartProps) {
  const [year, month] = currentPeriod.split('-').map(Number);
  const start = new Date(Date.UTC(year!, month! - 12, 1)).toISOString().slice(0, 7);
  const points = summary.por_mes.filter((item) => item.periodo >= start && item.periodo <= currentPeriod).map((item) => ({
    ...item,
    percentage: item.total - item.anulados ? Math.round(item.completos / (item.total - item.anulados) * 1000) / 10 : null,
    label: new Intl.DateTimeFormat('es-PE', { month: 'short', year: '2-digit', timeZone: 'America/Lima' }).format(new Date(`${item.periodo}-15T12:00:00-05:00`)),
  }));
  return <div className="maintenance-overview-chart">
    <ChartCard className="chart-period-independent" title="Cumplimiento mensual" subtitle="Últimos 12 meses · completos / no anulados">
      {points.some((item) => item.total > 0) ? <div className="chart-canvas maintenance-overview-plot" role="img" aria-label="Porcentaje completado por mes de los últimos 12 meses">
        <ResponsiveContainer width="100%" height="100%" minWidth={0}>
          <AreaChart data={points} margin={{ top: 12, right: 12, bottom: 0, left: -18 }} accessibilityLayer onClick={(state) => {
            const point = (state as unknown as { activePayload?: { payload?: { periodo: string } }[] }).activePayload?.[0]?.payload;
            if (point?.periodo) onMonth(point.periodo);
          }}>
            <defs><linearGradient id="preventive-server-trend-fill" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor={getStatusToken('Completado').color} stopOpacity={0.18} /><stop offset="100%" stopColor={getStatusToken('Completado').color} stopOpacity={0.01} /></linearGradient></defs>
            <CartesianGrid stroke={chartTokens.grid} strokeDasharray="3 4" vertical={false} />
            <XAxis dataKey="label" tick={{ ...chartAxisTick, fontSize: 12 }} tickLine={false} axisLine={false} interval="preserveStartEnd" tickMargin={12} minTickGap={18} />
            <YAxis domain={[0, 100]} ticks={[0, 25, 50, 75, 100]} tickFormatter={(value) => `${value}%`} tick={{ ...chartAxisTick, fontSize: 12 }} tickLine={false} axisLine={false} />
            <Tooltip content={({ active, payload }) => {
              if (!active || !payload?.length) return null;
              const point = payload[0]!.payload as (typeof points)[number];
              return <div className="preventive-completion-tooltip" style={chartTooltipStyle}><strong>{point.periodo}</strong><span>{point.percentage == null ? 'Sin dato' : `${point.percentage}% completado`}</span><span>{point.completos} de {point.total - point.anulados}</span></div>;
            }} />
            <Area type="monotone" fill="url(#preventive-server-trend-fill)" dataKey="percentage" name="Completo" stroke={getStatusToken('Completado').color} strokeWidth={2.5} dot={{ r: 4, strokeWidth: 0 }} activeDot={{ r: 6 }} connectNulls={false} isAnimationActive={false} />
          </AreaChart>
        </ResponsiveContainer>
      </div> : <EmptyState chart title="Sin datos de cumplimiento" description="No hay preventivos que coincidan con los filtros en los últimos 12 meses." />}
      <table className="chart-sr-only"><caption>Cumplimiento mensual de los últimos 12 meses</caption><thead><tr><th>Mes</th><th>Completados</th><th>No anulados</th><th>Porcentaje</th></tr></thead><tbody>{points.map((point) => <tr key={point.periodo}><th>{point.periodo}</th><td>{point.completos}</td><td>{point.total - point.anulados}</td><td>{point.percentage === null ? 'Sin registros' : `${point.percentage}%`}</td></tr>)}</tbody></table>
    </ChartCard>
  </div>;
}
