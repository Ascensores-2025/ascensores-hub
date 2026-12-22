import { useState, type CSSProperties } from 'react';
import { Popover } from 'antd';
import { CalendarDays, ClipboardCheck, Clock3, ClipboardList, ChevronDown } from 'lucide-react';
import type { MantenimientoPreventivo } from '../../types/modelosDominio';
import type { PreventiveSummary as PreventiveSummaryData } from '../../api/portalRepository';
import { chartTokens } from '../../theme/chartTokens';
import { getStatusToken } from '../../theme/statusTokens';

const states = ['Completado', 'En curso', 'Pendiente'] as const;
const statusIcons = { Completado: ClipboardCheck, 'En curso': Clock3, Pendiente: ClipboardList };
export const preventiveStatusColors = {
  Completado: getStatusToken('Completado').color,
  'En curso': chartTokens.blue,
  Pendiente: chartTokens.orange,
};
export function PreventiveSummary({ rows, summary }: { rows?: MantenimientoPreventivo[]; summary?: PreventiveSummaryData }) {
  const [pendingOpen, setPendingOpen] = useState(false);
  if (summary) return <ServerPreventiveSummary summary={summary} />;
  rows ??= [];
  const distribution = states.map((status) => {
    const count = rows.filter((row) => row.estado === status).length;
    return {
      status,
      count,
      percentage: rows.length ? (count / rows.length) * 100 : 0,
      color: preventiveStatusColors[status],
    };
  });
  const reasons = ['Pendiente de firma', 'Pendiente de aprobación', 'Sin desglosar'];
  const pendingDetails = (
    <dl className="operations-pending-details">
      {reasons.map((reason) => {
        const count = rows.filter(
          (row) =>
            row.estado === 'Pendiente' && (row.motivoPendiente ?? 'Sin desglosar') === reason,
        ).length;
        return reason === 'Sin desglosar' && !count ? null : (
          <div key={reason}>
            <dt>{reason}</dt>
            <dd>{count}</dd>
          </div>
        );
      })}
    </dl>
  );
  return (
    <section className="operations-summary" aria-label="Resumen de mantenimiento">
      <div className="operations-indices">
        <h2>Índices de mantenimiento</h2>
        <div className="operations-stats">
          <article className="operations-compact-stat maintenance-metric">
            <div className="maintenance-metric-heading">
              <span>Mantenimientos</span>
              <span className="maintenance-metric-icon" aria-hidden="true"><CalendarDays size={17} /></span>
            </div>
            <strong style={{ color: chartTokens.blue }}>{rows.length}</strong>
            <small>Total filtrado</small>
          </article>
          {distribution.map(({ status, count, percentage, color }) => {
            const Icon = statusIcons[status];
            const content = (
              <>
                <div className="maintenance-metric-heading">
                  <span>{status} {status === 'Pendiente' && <ChevronDown size={13} aria-hidden="true" />}</span>
                  <span className="maintenance-metric-icon" style={{ color }} aria-hidden="true"><Icon size={17} /></span>
                </div>
                <strong style={{ color }}>{Math.round(percentage)}%</strong>
                <small>{count} {count === 1 ? 'mantenimiento' : 'mantenimientos'}</small>
              </>
            );
            return status === 'Pendiente' ? (
              <Popover
                key={status}
                title="Desglose de pendientes"
                content={pendingDetails}
                trigger="click"
                open={pendingOpen}
                onOpenChange={setPendingOpen}
              >
                <button
                  type="button"
                  className="operations-compact-stat maintenance-metric operations-pending-index"
                  aria-expanded={pendingOpen}
                  aria-label={`Pendiente: ${count}. Ver desglose de pendientes`}
                >
                  {content}
                </button>
              </Popover>
            ) : (
              <article className={`operations-compact-stat maintenance-metric${status === 'Completado' ? ' preventive-metric-completed' : ''}`} key={status}>
                {content}
              </article>
            );
          })}
        </div>
      </div>
    </section>
  );
}

function ServerPreventiveSummary({ summary }: { summary: PreventiveSummaryData }) {
  const [detailsOpen, setDetailsOpen] = useState(false);
  const totalByState = summary.por_estado.reduce((sum, item) => sum + item.total, 0);
  const withoutState = Math.max(0, summary.total - totalByState);
  const complete = summary.por_estado.filter((item) => item.estado === 'Completo' || item.estado === 'Completado').reduce((sum, item) => sum + item.total, 0);
  const pending = summary.por_estado.find((item) => item.estado === 'Pendiente');
  const secondary = summary.por_estado.filter((item) => item.estado !== 'Completo' && item.estado !== 'Completado' && item.estado !== 'Pendiente' && item.total > 0);
  const content = (
    <dl className="operations-pending-details">
      {summary.por_estado.map(({ estado, total }) => <div key={estado}><dt>{estado}</dt><dd>{total}</dd></div>)}
      <div><dt>Sin estado</dt><dd>{withoutState}</dd></div>
    </dl>
  );
  const percent = (value: number | null) => value == null ? '—' : `${(Math.round(value * 10) / 10).toFixed(1)}%`;
  const statusPercent = (count: number) => summary.total ? percent(count / summary.total * 100) : '—';
  const stateTone = (status: string) => {
    if (status === 'Completo') return getStatusToken('Completado');
    if (status === 'Pendiente' || status === 'Regularizar firma') return getStatusToken('Pendiente');
    if (status === 'Rechazado') return getStatusToken('Parado');
    if (status === 'Observado') return getStatusToken('Provisional');
    return getStatusToken(status);
  };
  const metricStyle = (status: string) => {
    const token = stateTone(status);
    return { '--metric-color': token.color, '--metric-tint': token.background, '--metric-border': token.background } as CSSProperties;
  };
  const primary = [
    { status: 'Completo', count: complete, rate: statusPercent(complete), detail: `${complete} de ${summary.total} registros`, icon: ClipboardCheck },
    { status: 'Pendiente', count: pending?.total ?? 0, rate: statusPercent(pending?.total ?? 0), detail: `${pending?.total ?? 0} de ${summary.total} registros`, icon: ClipboardList },
  ];
  return (
    <section className="operations-summary preventive-summary-panel maintenance-indicators-panel" aria-label="Índices de mantenimiento">
      <div className="operations-indices">
        <header className="maintenance-indicators-heading"><h2>Índices de mantenimiento</h2></header>
        <div className="maintenance-indicators-grid">
          <Popover title="Mantenimientos por estado" content={content} trigger="click" open={detailsOpen} onOpenChange={setDetailsOpen}>
            <button type="button" className="operations-compact-stat maintenance-metric preventive-metric-total" aria-expanded={detailsOpen} aria-haspopup="dialog" aria-label={`Total filtrado: ${summary.total}. Ver catálogo completo de estados`}>
              <div className="maintenance-metric-heading"><span>Total</span><span className="maintenance-metric-icon" aria-hidden="true"><CalendarDays size={17} /><ChevronDown size={13} /></span></div>
              <strong>{summary.total.toLocaleString('es-PE')}</strong>
              <small>Ver estados</small>
            </button>
          </Popover>
          {primary.map(({ status, rate, detail, icon: Icon }) => (
            <article className={`operations-compact-stat maintenance-metric ${status === 'Completo' ? 'preventive-metric-completed' : 'preventive-metric-pending'}`} style={metricStyle(status)} key={status}>
              <div className="maintenance-metric-heading"><span>{status === 'Completo' ? 'Completado' : status}</span><span className="maintenance-metric-icon" aria-hidden="true"><Icon size={17} /></span></div>
              <strong>{rate}</strong>
              <small>{detail}</small>
            </article>
          ))}
          {secondary.map(({ estado, total }) => {
            const Icon = estado === 'Anulado' ? Clock3 : ClipboardList;
            return <article className="operations-compact-stat maintenance-metric" style={metricStyle(estado)} key={estado}>
              <div className="maintenance-metric-heading"><span>{estado}</span><span className="maintenance-metric-icon" aria-hidden="true"><Icon size={17} /></span></div>
              <strong>{statusPercent(total)}</strong>
              <small>{total} de {summary.total} registros</small>
            </article>;
          })}
        </div>
      </div>
    </section>
  );
}
