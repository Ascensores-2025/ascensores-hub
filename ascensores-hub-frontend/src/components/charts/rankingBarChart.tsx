import { useState } from 'react';
import { EmptyState } from '../feedback/emptyState';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  LabelList,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { chartAxisTick, chartTokens, chartTooltipStyle } from '../../theme/chartTokens';

export function RankingBarChart({
  data,
  color = chartTokens.blue,
  showLocationLabels = true,
  selectedNames = [],
  onSelect,
}: {
  data: { name: string; value: number; ubicacion?: string }[];
  color?: string;
  showLocationLabels?: boolean;
  selectedNames?: string[];
  onSelect?: (name: string) => void;
}) {
  const [plotWidth, setPlotWidth] = useState(360);
  if (!data.length)
    return (
      <EmptyState
        chart
        title="Sin datos para el ranking"
        description="No hay llamadas que coincidan con la selección actual."
      />
    );
  const mostrarUbicacion = showLocationLabels && data.some((punto) => punto.ubicacion);
  const axisWidth = Math.min(300, Math.floor(plotWidth * 0.43));
  const labelWidth = Math.max(1, axisWidth - 18);
  const height = Math.max(210, data.length * 48 + 34);
  return (
    <div>
      <div
        className="chart-canvas chart-canvas-ranking"
        style={{ height }}
        role={onSelect ? 'group' : 'img'}
        aria-label="Ranking por cantidad de llamadas"
      >
        <ResponsiveContainer
          width="100%"
          height="100%"
          minWidth={0}
          onResize={(width) => { if (width > 0) setPlotWidth(Math.floor(width)); }}
        >
          <BarChart
            data={data}
            layout="vertical"
            margin={{
              top: 4,
              right: 36,
              bottom: 0,
              left: 0,
            }}
            accessibilityLayer
          >
            <CartesianGrid stroke={chartTokens.grid} horizontal={false} />
            <XAxis
              type="number"
              allowDecimals={false}
              tick={chartAxisTick}
              axisLine={false}
              tickLine={false}
            />
            <YAxis
              type="category"
              dataKey="name"
              tick={({ x, y, payload }) => {
                if (typeof x !== 'number' || typeof y !== 'number') return <g />;
                const name = String(payload.value);
                const location = mostrarUbicacion
                  ? data.find((item) => item.name === name)?.ubicacion
                  : undefined;
                return (
                  <foreignObject x={x - labelWidth} y={y - 21} width={labelWidth} height={42}>
                    <div
                      className="ranking-axis-label"
                      title={location ? `${name} · ${location}` : name}
                    >
                      <span>{name}</span>
                      {location && <small>{location}</small>}
                    </div>
                  </foreignObject>
                );
              }}
              interval={0}
              width={axisWidth}
              axisLine={false}
              tickLine={false}
            />
            <Tooltip
              contentStyle={{
                ...chartTooltipStyle,
                maxWidth: Math.max(1, Math.min(300, plotWidth - 16)),
                whiteSpace: 'normal',
                overflowWrap: 'anywhere',
              }}
              cursor={{ fill: '#16549A08' }}
              formatter={(value) => [value, 'Llamadas']}
              labelFormatter={(label) => {
                const punto = data.find((item) => item.name === String(label));
                return punto?.ubicacion ? `${label} · ${punto.ubicacion}` : label;
              }}
            />
            <Bar
              dataKey="value"
              name="Llamadas"
              fill={color}
              maxBarSize={15}
              radius={[0, 3, 3, 0]}
              isAnimationActive={false}
            >
              {data.map((point) => (
                <Cell
                  key={point.name}
                  opacity={!selectedNames.length || selectedNames.includes(point.name) ? 1 : 0.3}
                  stroke={selectedNames.includes(point.name) ? chartTokens.ink : undefined}
                  strokeWidth={selectedNames.includes(point.name) ? 2 : 0}
                  cursor={onSelect ? 'pointer' : undefined}
                  role={onSelect ? 'button' : undefined}
                  tabIndex={onSelect ? 0 : undefined}
                  aria-label={onSelect ? `${point.name}: ${point.value} llamadas` : undefined}
                  aria-pressed={onSelect ? selectedNames.includes(point.name) : undefined}
                  onClick={onSelect ? () => onSelect(point.name) : undefined}
                  onKeyDown={
                    onSelect
                      ? (event) => {
                          if (event.key === 'Enter' || event.key === ' ') {
                            event.preventDefault();
                            onSelect(point.name);
                          }
                        }
                      : undefined
                  }
                />
              ))}
              <LabelList dataKey="value" position="right" fill={chartTokens.ink} fontSize={13} />
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      </div>
      <table className="chart-sr-only">
        <caption>Ranking por cantidad de llamadas</caption>
        <tbody>
          {data.map((point, index) => (
            <tr key={`${point.name}-${index}`}>
              <th>
                {point.name}
                {mostrarUbicacion && point.ubicacion ? ` · ${point.ubicacion}` : ''}
              </th>
              <td>{point.value}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
