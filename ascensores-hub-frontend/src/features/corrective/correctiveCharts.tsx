import { EmptyState } from '../../components/feedback/emptyState';
import {
  CartesianGrid,
  Bar,
  ComposedChart,
  Legend,
  Line,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { ChartCard } from '../../components/charts/chartCard';
import { chartAxisTick, chartTokens, chartTooltipStyle } from '../../theme/chartTokens';
import type { CorrectiveSummary } from '../../api/correctiveContracts';
const months = ['Ene', 'Feb', 'Mar', 'Abr', 'May', 'Jun', 'Jul', 'Ago', 'Sep', 'Oct', 'Nov', 'Dic'];
const quoteColors = [chartTokens.orange, chartTokens.teal, chartTokens.purple, chartTokens.gold];
const compactAmount = new Intl.NumberFormat('es-PE', { notation: 'compact', maximumFractionDigits: 1 });
const fullAmount = new Intl.NumberFormat('es-PE', {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

function quoteLabel(currency: string | null) {
  return currency ? `Cotizado (${currency})` : 'Cotizado sin moneda';
}

export function CorrectiveCharts({
  summary,
  onMonth,
}: {
  summary: CorrectiveSummary;
  onMonth: (month: string) => void;
}) {
  const monthly = summary.por_mes.map((point) => ({
    ...point,
    cotizaciones: point.cotizaciones ?? [],
    label: `${months[Number(point.periodo.slice(5, 7)) - 1]} ${point.periodo.slice(2, 4)}`,
  }));
  const currencies = [...new Set(monthly.flatMap((point) => point.cotizaciones.map((quote) => quote.moneda)))];
  const hasActivity = monthly.some((point) => point.total > 0 || point.cotizaciones.length > 0);
  return (
    <div className="maintenance-overview-chart">
      <ChartCard
        className="chart-period-independent"
        title="Cotizaciones autorizadas por mes"
        subtitle="Correctivos en barras de fondo"
      >
        {hasActivity ? (
          <div
            className="chart-canvas maintenance-overview-plot"
            role="img"
            aria-label="Montos cotizados por mes durante los últimos 12 meses, con correctivos en barras de fondo"
          >
            <ResponsiveContainer width="100%" height="100%" minWidth={0}>
              <ComposedChart
                data={monthly}
                margin={{ top: 12, right: 8, bottom: 0, left: 0 }}
                accessibilityLayer
                onClick={(state) => {
                  const point = monthly.find((item) => item.label === state.activeLabel);
                  if (point && (point.total > 0 || point.cotizaciones.length > 0)) onMonth(point.periodo);
                }}
              >
                <CartesianGrid stroke={chartTokens.grid} vertical={false} />
                <XAxis
                  dataKey="label"
                  tick={{ ...chartAxisTick, fontSize: 12 }}
                  tickLine={false}
                  axisLine={false}
                  interval="preserveStartEnd"
                />
                <YAxis
                  yAxisId="correctivos"
                  width={36}
                  allowDecimals={false}
                  tick={{ ...chartAxisTick, fontSize: 12 }}
                  tickLine={false}
                  axisLine={false}
                />
                {currencies.length > 0 && (
                  <YAxis
                    yAxisId="cotizado"
                    orientation="right"
                    width={52}
                    tick={{ ...chartAxisTick, fontSize: 11 }}
                    tickLine={false}
                    axisLine={false}
                    tickFormatter={(value: number) => compactAmount.format(value)}
                  />
                )}
                <Tooltip
                  content={({ active, label }) => {
                    const point = monthly.find((item) => item.label === label);
                    return active && point ? (
                      <div className="preventive-completion-tooltip" style={chartTooltipStyle}>
                        <strong>{point.periodo.split('-').reverse().join('/')}</strong>
                        <span>Correctivos: {point.total}</span>
                        {point.cotizaciones.length ? point.cotizaciones.map((quote) => (
                          <span key={quote.moneda ?? 'sin-moneda'}>
                            {quoteLabel(quote.moneda)}: {fullAmount.format(Number(quote.monto))}
                          </span>
                        )) : <span>Sin cotizaciones autorizadas</span>}
                      </div>
                    ) : null;
                  }}
                />
                <Legend />
                <Bar
                  yAxisId="correctivos"
                  dataKey="total"
                  name="Correctivos"
                  fill={chartTokens.columnContext}
                  fillOpacity={0.32}
                  maxBarSize={36}
                  isAnimationActive={false}
                />
                {currencies.map((currency, index) => (
                  <Line
                    key={currency ?? 'sin-moneda'}
                    yAxisId="cotizado"
                    dataKey={(point: (typeof monthly)[number]) => Number(
                      point.cotizaciones.find((quote) => quote.moneda === currency)?.monto ?? 0,
                    )}
                    name={quoteLabel(currency)}
                    stroke={quoteColors[index % quoteColors.length]}
                    strokeWidth={2}
                    dot={{ r: 3 }}
                    isAnimationActive={false}
                  />
                ))}
              </ComposedChart>
            </ResponsiveContainer>
          </div>
        ) : (
          <EmptyState
            chart
            title="Sin cotizaciones ni correctivos en los últimos 12 meses"
          />
        )}
      </ChartCard>
    </div>
  );
}
