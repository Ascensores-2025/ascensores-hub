import { ChartCard } from './chartCard';
import { EmptyState } from '../feedback/emptyState';
import './machineCallsChart.css';

type MachineCount = { id: string; name: string; value: number; locacion: string; ubicacion?: string };
const previewSize = 4;

export function MachineCallsChart({
  data,
  totalCalls,
}: {
  data: MachineCount[];
  totalCalls: number;
}) {
  const machines = data.filter(({ id, name, value }) =>
    id.trim() && name.trim() && Number.isSafeInteger(value) && value > 0,
  );
  const max = machines.reduce((largest, { value }) => Math.max(largest, value), 1);
  function ranking(items: MachineCount[]) {
    if (!items.length)
      return (
        <EmptyState
          chart
          title="Sin llamadas por máquina"
          description="No hay llamadas que coincidan con los filtros actuales."
        />
      );
    return (
      <div className="machine-calls-ranking">
        <section className="machine-calls-branch" aria-label="Ranking de máquinas">
          <ul>
            {items.map((item) => {
              const locations = [...new Set([item.ubicacion?.trim(), item.locacion.trim()].filter(Boolean))];
              const location = locations.join(' · ') || 'Sin ubicación registrada';
              return (
                <li key={item.id}>
                  <div className="machine-calls-label" title={`${item.name} · ${location}`}>
                    <strong>{item.name}</strong>
                    <span>{location}</span>
                  </div>
                  <div className="machine-calls-value">
                    <span className="machine-calls-track" aria-hidden="true">
                      <span style={{ width: `${(item.value / max) * 100}%` }} />
                    </span>
                    <b>
                      {item.value}
                      <span className="chart-sr-only">{item.value === 1 ? ' llamada' : ' llamadas'}</span>
                    </b>
                  </div>
                </li>
              );
            })}
          </ul>
        </section>
      </div>
    );
  }
  return (
    <ChartCard
      title="Llamadas por máquina"
      subtitle={`${totalCalls} ${totalCalls === 1 ? 'llamada' : 'llamadas'} · ${machines.length} ${machines.length === 1 ? 'máquina' : 'máquinas'}`}
      expandedContent={ranking(machines)}
    >
      {ranking(machines.slice(0, previewSize))}
      {machines.length > previewSize && (
        <p className="emergency-chart-note">
          Se muestran {previewSize} de {machines.length} máquinas. Amplía el gráfico para verlas todas.
        </p>
      )}
    </ChartCard>
  );
}
