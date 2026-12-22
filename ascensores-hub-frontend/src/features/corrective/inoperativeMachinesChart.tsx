import { EmptyState } from '../../components/feedback/emptyState';
import type { Maquina } from '../../types/modelosDominio';
import { ChartCard } from '../../components/charts/chartCard';
import { getStatusToken } from '../../theme/statusTokens';

export function InoperativeMachinesChart({
  machines,
  daysSince,
  loading,
}: {
  machines: Maquina[];
  daysSince: (date?: string) => number | null;
  loading: boolean;
}) {
  const rows = machines
    .map((machine) => ({ machine, days: daysSince(machine.fechaInicioInoperatividad) }))
    .filter((row): row is { machine: Maquina; days: number } => row.days !== null)
    .sort((a, b) => b.days - a.days || a.machine.codigo.localeCompare(b.machine.codigo));
  const missingDates = machines.length - rows.length;
  const maximum = Math.max(1, ...rows.map((row) => row.days));
  const rawStep = maximum / 4;
  const magnitude = 10 ** Math.floor(Math.log10(rawStep));
  const step = [1, 2, 5, 10].map((value) => value * magnitude).find((value) => value >= rawStep)!;
  const axisStep = Math.max(1, step);
  const axisMaximum = axisStep * 4;
  const ticks = Array.from({ length: 5 }, (_, index) => index * axisStep);
  const renderPlot = (expanded: boolean) => (
    <>
      {loading ? (
        <p className="operations-muted" role="status">
          Cargando máquinas…
        </p>
      ) : rows.length ? (
        <div className="corrective-inoperative-dotplot">
          <ol
            className="corrective-inoperative-ranking"
            aria-label="Máquinas ordenadas por días parados, de mayor a menor"
          >
            {(expanded ? rows : rows.slice(0, 3)).map(({ machine, days }) => (
              <li key={machine.id}>
                <div className="corrective-inoperative-label">
                  <strong>{machine.codigo}</strong>
                  <span>
                    {machine.nombre} · {machine.locacion}
                  </span>
                </div>
                <div className="corrective-inoperative-plot-row" aria-hidden="true">
                  {ticks.map((tick) => (
                    <i
                      key={tick}
                      className="corrective-inoperative-gridline"
                      style={{ left: `${(tick / axisMaximum) * 100}%` }}
                    />
                  ))}
                  <span className="corrective-inoperative-guide" />
                  <span
                    className="corrective-inoperative-dot"
                    style={{
                      left: `${(days / axisMaximum) * 100}%`,
                      background: getStatusToken('Parado').color,
                    }}
                  />
                </div>
                <strong className="corrective-inoperative-days">
                  {days} {days === 1 ? 'día' : 'días'}
                </strong>
              </li>
            ))}
          </ol>
          <div className="corrective-inoperative-axis" aria-hidden="true">
            <span />
            <div>
              {ticks.map((tick) => (
                <span key={tick} style={{ left: `${(tick / axisMaximum) * 100}%` }}>
                  {tick}
                </span>
              ))}
            </div>
            <span>Días</span>
          </div>
        </div>
      ) : (
        <EmptyState
          chart
          title={machines.length ? 'Sin fechas de inoperatividad' : 'Sin máquinas inoperativas'}
          description={
            machines.length
              ? 'Las máquinas no tienen una fecha de inicio registrada. Puedes consultarlas en la pestaña Máquinas inoperativas.'
              : 'No hay equipos parados para las locaciones y la búsqueda seleccionadas.'
          }
        />
      )}
      {!loading && missingDates > 0 && rows.length > 0 && (
        <p className="preventive-chart-note">
          {missingDates}{' '}
          {missingDates === 1
            ? 'máquina sin fecha de inicio; se muestra'
            : 'máquinas sin fecha de inicio; se muestran'}{' '}
          en la tabla.
        </p>
      )}
      {!loading && !expanded && rows.length > 3 && (
        <p className="preventive-chart-note">
          Se muestran 3 de {rows.length} máquinas. Amplía el gráfico para verlas todas.
        </p>
      )}
    </>
  );
  return (
    <ChartCard
      title="Días parados por máquina"
      subtitle={
        !loading && rows.length > 3
          ? `Estado actual · se muestran 3 de ${rows.length} máquinas`
          : 'Estado actual · ordenado de mayor a menor antigüedad'
      }
      expandedContent={renderPlot(true)}
    >
      {renderPlot(false)}
    </ChartCard>
  );
}
