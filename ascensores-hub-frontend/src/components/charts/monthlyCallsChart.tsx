import { EmptyState } from '../feedback/emptyState';
import {
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { chartAxisTick, chartTokens, chartTooltipStyle } from '../../theme/chartTokens';

export function MonthlyCallsChart({
  data,
  years,
}: {
  data: { month: string; [year: number]: number }[];
  years: number[];
}) {
  if (!data.some((point) => years.some((year) => point[year]! > 0)))
    return (
      <EmptyState
        chart
        title="Sin datos para comparar"
        description="Selecciona otros años o revisa los filtros de equipos."
      />
    );

  const maxValue = Math.max(0, ...data.flatMap((point) => years.map((year) => point[year] ?? 0)));
  const axisWidth = Math.max(44, String(Math.ceil(maxValue * 1.5)).length * 9 + 16);
  return (
    <div>
      <div className="chart-series-legend" aria-label="Años comparados">
        {years.map((year, index) => (
          <span key={year}>
            <i
              style={{
                background: [
                  chartTokens.lightBlue,
                  chartTokens.purple,
                  chartTokens.orange,
                  chartTokens.blue,
                ][index % 4],
              }}
            />
            {year}
          </span>
        ))}
      </div>
      <div
        className="chart-canvas chart-canvas-monthly"
        role="img"
        aria-label={`Llamadas mensuales: ${years.join(', ')}`}
      >
        <ResponsiveContainer width="100%" height="100%" minWidth={0}>
          <LineChart
            data={data}
            margin={{ top: 16, right: 16, bottom: 0, left: 4 }}
            accessibilityLayer
          >
            <CartesianGrid stroke={chartTokens.grid} vertical={false} />
            <XAxis
              dataKey="month"
              tick={chartAxisTick}
              axisLine={false}
              tickLine={false}
              minTickGap={14}
            />
            <YAxis
              allowDecimals={false}
              tick={chartAxisTick}
              axisLine={false}
              tickLine={false}
              width={axisWidth}
            />
            <Tooltip contentStyle={chartTooltipStyle} />
            {years.map((year, index) => {
              const color = [
                chartTokens.lightBlue,
                chartTokens.purple,
                chartTokens.orange,
                chartTokens.blue,
              ][index % 4]!;

              return (
                <Line
                  key={year}
                  dataKey={String(year)}
                  name={String(year)}
                  stroke={color}
                  strokeWidth={2.5}
                  dot={{ r: 2, fill: color, strokeWidth: 0 }}
                  activeDot={{ r: 5 }}
                  isAnimationActive={false}
                />
              );
            })}
          </LineChart>
        </ResponsiveContainer>
      </div>
      <table className="chart-sr-only">
        <caption>Llamadas mensuales por año</caption>
        <thead>
          <tr>
            <th>Mes</th>
            {years.map((year) => (
              <th key={year}>{year}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {data.map((point) => (
            <tr key={point.month}>
              <th>{point.month}</th>
              {years.map((year) => (
                <td key={year}>{point[year]}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
