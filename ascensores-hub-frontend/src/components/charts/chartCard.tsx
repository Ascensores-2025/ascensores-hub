import { useId, useState, type ReactNode } from 'react';
import { Button, Modal } from 'antd';
import { Expand, Minimize2 } from 'lucide-react';
import './charts.css';

export function ChartCard({
  title,
  subtitle,
  extra,
  children,
  expandedContent,
  className = '',
}: {
  title: string;
  subtitle?: string;
  extra?: ReactNode;
  children: ReactNode;
  expandedContent?: ReactNode;
  className?: string;
}) {
  const titleId = useId();
  const [expanded, setExpanded] = useState(false);
  const chartContent = <div className="chart-card-content">{children}</div>;
  return (
    <section className={`chart-card ${className}`} aria-labelledby={titleId}>
      <header className="chart-card-header">
        <div>
          <h3 id={titleId}>{title}</h3>
          {subtitle && <p>{subtitle}</p>}
        </div>
        <div className="chart-card-header-actions">
          {extra && <div className="chart-card-extra">{extra}</div>}
          <Button
            type="text"
            size="small"
            className="chart-card-expand"
            aria-label={`${expanded ? 'Cerrar ampliación de' : 'Ampliar'} gráfico: ${title}`}
            title={expanded ? 'Cerrar vista ampliada' : 'Ampliar gráfico'}
            icon={
              expanded ? (
                <Minimize2 size={16} aria-hidden="true" />
              ) : (
                <Expand size={16} aria-hidden="true" />
              )
            }
            onClick={() => setExpanded((current) => !current)}
          />
        </div>
      </header>
      {chartContent}
      <Modal
        open={expanded}
        title={title}
        onCancel={() => setExpanded(false)}
        footer={null}
        width="min(1080px, calc(100vw - 32px))"
        className="chart-expand-modal"
        destroyOnHidden
        centered
      >
        {expandedContent ? (
          <div className="chart-card-content">{expandedContent}</div>
        ) : (
          chartContent
        )}
      </Modal>
    </section>
  );
}
