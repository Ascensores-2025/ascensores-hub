import { Button, Popover } from 'antd';
import { CalendarDays, ChevronDown, ChevronRight, ClipboardCheck, ClipboardList } from 'lucide-react';
import type { CSSProperties } from 'react';
import { getMaintenanceStatusToken } from '../../theme/statusTokens';
import type { CorrectiveQuoteAmount, CorrectiveSummary as Summary } from '../../api/correctiveContracts';

const formatQuoteTotal = new Intl.NumberFormat('es-PE', {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

export function CorrectiveQuoteAmounts({ amounts }: { amounts: CorrectiveQuoteAmount[] }) {
  return amounts.length ? (
    <span className="corrective-quote-amounts">
      {amounts.map(({ moneda, monto }) => (
        <span key={moneda ?? 'sin-moneda'}>
          <strong>{moneda ? `${moneda} ` : ''}{formatQuoteTotal.format(Number(monto))}</strong>
          {!moneda && <small>Sin moneda registrada</small>}
        </span>
      ))}
    </span>
  ) : <strong>{formatQuoteTotal.format(0)}</strong>;
}

function CorrectiveQuoteTotal({ amounts, onOpen }: { amounts: CorrectiveQuoteAmount[]; onOpen: () => void }) {
  return (
    <button
      type="button"
      className="chart-card corrective-quote-total"
      aria-haspopup="dialog"
      onClick={onOpen}
    >
      <span className="corrective-quote-heading">
        Total cotizado del período
        <ChevronRight size={15} aria-hidden="true" />
      </span>
      <CorrectiveQuoteAmounts amounts={amounts} />
    </button>
  );
}

export function CorrectiveSummary({ summary, onOpenNegotiations }: { summary: Summary; onOpenNegotiations: () => void }) {
  const machines = summary.top_maquinas ?? [];
  const unclassified = summary.total - summary.por_estado.reduce((total, item) => total + item.total, 0);
  const states = unclassified > 0
    ? [...summary.por_estado, { id_estado_mantenimiento: null, estado: 'Sin estado', total: unclassified }]
    : summary.por_estado;
  return (
    <section
      className="maintenance-indicators-panel"
      aria-labelledby="corrective-indicators-title"
    >
      <header className="maintenance-indicators-heading">
        <h2 id="corrective-indicators-title">Indicadores generales</h2>
          <Popover
            title="Máquinas impactadas"
            trigger="click"
            placement="bottomRight"
            content={machines.length ? (
              <ol className="corrective-machine-top">
                {machines.map((machine) => (
                  <li key={machine.maquina_pk}>
                    <div className="corrective-machine-row">
                      <span>
                        <b>{machine.unidad || machine.id_maquina}</b>
                        <small>{[machine.maquina, machine.local].filter(Boolean).join(' · ')}</small>
                      </span>
                      <strong>{machine.total} {machine.total === 1 ? 'correctivo' : 'correctivos'}</strong>
                    </div>
                  </li>
                ))}
              </ol>
            ) : <p className="corrective-machine-empty">No hay correctivos para mostrar.</p>}
          >
            <Button type="text" size="small" icon={<ChevronDown size={14} aria-hidden="true" />}>
              Máquinas impactadas
            </Button>
          </Popover>
      </header>
      <div className="maintenance-indicators-grid">
        <article className="operations-compact-stat maintenance-metric">
          <div className="maintenance-metric-heading">
            <span>Total</span>
            <span className="maintenance-metric-icon" aria-hidden="true"><CalendarDays size={17} /></span>
          </div>
          <strong>{summary.total.toLocaleString('es-PE')}</strong>
          <small>Correctivos filtrados</small>
        </article>
        <CorrectiveQuoteTotal amounts={summary.total_cotizado} onOpen={onOpenNegotiations} />
        {states.map(({ id_estado_mantenimiento, estado, total }) => {
          const token = getMaintenanceStatusToken(estado);
          const Icon = estado === 'Completo' || estado === 'Completado' ? ClipboardCheck : ClipboardList;
          const rate = summary.total ? `${(total / summary.total * 100).toFixed(1)}%` : '—';
          const style = {
            '--metric-color': token.color,
            '--metric-tint': token.background,
            '--metric-border': token.background,
          } as CSSProperties;
          return (
            <article className="operations-compact-stat maintenance-metric" style={style} key={id_estado_mantenimiento ?? 'sin-estado'}>
              <div className="maintenance-metric-heading">
                <span>{estado}</span>
                <span className="maintenance-metric-icon" aria-hidden="true"><Icon size={17} /></span>
              </div>
              <strong>{rate}</strong>
              <small>{total} de {summary.total} registros</small>
            </article>
          );
        })}
      </div>
    </section>
  );
}
