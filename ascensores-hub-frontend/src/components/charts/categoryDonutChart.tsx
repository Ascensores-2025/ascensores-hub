import { EmptyState } from '../feedback/emptyState';
import { Cell, Pie, PieChart, ResponsiveContainer, Tooltip } from 'recharts';
import { categoryColors, chartTokens, chartTooltipStyle } from '../../theme/chartTokens';

export function CategoryDonutChart({
  data,
  selectedNames = [],
  onSelect,
}: {
  data: { name: string; value: number; label?: string }[];
  selectedNames?: string[];
  onSelect?: (name: string) => void;
}) {
  const total = data.reduce((sum, point) => sum + point.value, 0);
  if (!data.length || total <= 0)
    return (
      <EmptyState
        chart
        title="Sin llamadas por categoría"
        description="Prueba otra categoría o ajusta el período seleccionado."
      />
    );
  const points = data.map((point, index) => ({
    ...point,
    label: point.label ?? point.name,
    fill: categoryColors[index % categoryColors.length],
  }));
  return (
    <div className="category-donut-chart">
      <div
        className="chart-donut-plot"
        role={onSelect ? 'group' : 'img'}
        aria-label={`Distribución por categoría. Total: ${total} llamadas.`}
      >
        <ResponsiveContainer width="100%" height="100%" minWidth={0}>
          <PieChart accessibilityLayer>
            <Pie
              data={points}
              dataKey="value"
              nameKey="label"
              innerRadius="64%"
              outerRadius="90%"
              cx="50%"
              cy="50%"
              paddingAngle={1}
              stroke="white"
              strokeWidth={2}
              isAnimationActive={false}
            >
              {points.map((point) => (
                <Cell
                  key={point.name}
                  fill={point.fill}
                  opacity={!selectedNames.length || selectedNames.includes(point.name) ? 1 : 0.3}
                  stroke={selectedNames.includes(point.name) ? chartTokens.ink : 'white'}
                  strokeWidth={selectedNames.includes(point.name) ? 3 : 2}
                  cursor={onSelect ? 'pointer' : undefined}
                  onClick={onSelect ? () => onSelect(point.name) : undefined}
                />
              ))}
            </Pie>
            <Tooltip contentStyle={chartTooltipStyle} formatter={(value) => [value, 'Llamadas']} />
          </PieChart>
        </ResponsiveContainer>
        <div className="chart-donut-total" aria-hidden="true">
          <strong style={{ color: chartTokens.blue }}>{total.toLocaleString('es-PE')}</strong>
          <span>Llamadas</span>
        </div>
      </div>
      <ul className="chart-category-legend" aria-label="Llamadas por categoría">
        {points.map((point, index) => (
          <li key={`${point.name}-${index}`}>
            {onSelect ? (
              <button
                type="button"
                className="chart-category-choice"
                aria-pressed={selectedNames.includes(point.name)}
                onClick={() => onSelect(point.name)}
              >
                <i style={{ background: point.fill }} aria-hidden="true" />
                <span title={point.label}>{point.label}</span>
                <strong>{point.value.toLocaleString('es-PE')}</strong>
              </button>
            ) : (
              <>
                <i style={{ background: point.fill }} />
                <span title={point.label}>{point.label}</span>
                <strong>{point.value.toLocaleString('es-PE')}</strong>
              </>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}
