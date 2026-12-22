import { EmptyState } from '../feedback/emptyState';
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { chartAxisTick, chartTokens, chartTooltipStyle } from '../../theme/chartTokens';

export function DailyCallsChart({
  data,
  selectedDays,
  onSelectDay,
  annual = false,
  monthly = false,
}: {
  data: { day: number; count: number }[];
  selectedDays: number[];
  onSelectDay: (day: number) => void;
  annual?: boolean;
  monthly?: boolean;
}) {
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
  if (!data.some((point) => point.count > 0))
    return (
      <EmptyState
        chart
        title="Sin llamadas en este período"
        description="Selecciona otro período o restablece los filtros."
      />
    );
  const points = data.map((point) => ({
    ...point,
    fill:
      annual || monthly || selectedDays.includes(point.day)
        ? chartTokens.blue
        : chartTokens.columnContext,
  }));
  return (
    <div className="daily-calls-chart">
      <div
        className="chart-canvas chart-canvas-daily"
        role="img"
        aria-label={
          annual
            ? 'Cantidad de llamadas por año.'
            : monthly
              ? 'Cantidad de llamadas por mes. Se muestran los doce meses del año.'
              : 'Cantidad de llamadas por día. Selecciona una barra para consultar el detalle del día.'
        }
      >
        <ResponsiveContainer width="100%" height="100%" minWidth={0}>
          <BarChart
            data={points}
            margin={{ top: 12, right: 8, bottom: 0, left: -14 }}
            accessibilityLayer
          >
            <CartesianGrid stroke={chartTokens.grid} vertical={false} />
            <XAxis
              dataKey="day"
              tickFormatter={monthly ? (month) => monthLabels[Number(month) - 1]! : undefined}
              interval={monthly ? 0 : undefined}
              axisLine={false}
              tickLine={false}
              tick={chartAxisTick}
              minTickGap={4}
            />
            <YAxis
              allowDecimals={false}
              axisLine={false}
              tickLine={false}
              tick={chartAxisTick}
              width={36}
            />
            <Tooltip
              contentStyle={chartTooltipStyle}
              cursor={{ fill: '#16549A08' }}
              labelFormatter={(day) =>
                monthly ? monthLabels[Number(day) - 1] : `${annual ? 'Año' : 'Día'} ${day}`
              }
              formatter={(value) => [value, 'Llamadas']}
            />
            <Bar
              dataKey="count"
              name="Llamadas"
              fill={chartTokens.blue}
              maxBarSize={20}
              radius={[2, 2, 0, 0]}
              isAnimationActive={false}
              cursor={annual || monthly ? 'default' : 'pointer'}
              onClick={(_entry, index) => {
                const point = data[index];
                if (point && !annual && !monthly) onSelectDay(point.day);
              }}
            />
          </BarChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}
