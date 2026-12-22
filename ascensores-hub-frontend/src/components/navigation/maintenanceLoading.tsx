import { Skeleton } from 'antd';
import './maintenanceLoading.css';

function Line({ width = '100%', height = 16 }: { width?: string | number; height?: number }) {
  return <Skeleton.Input active block style={{ width, height, minWidth: 0 }} />;
}

function MonthlyChart() {
  return (
    <section className="maintenance-loading-panel maintenance-loading-monthly">
      <Line width="45%" height={20} />
      <Line width="65%" height={12} />
      <div className="maintenance-loading-plot">
        {[96, 72, 44, 78, 70, 68, 62, 94, 155, 110, 144, 58].map((height, index) => (
          <div key={index}>
            <Line height={height} />
          </div>
        ))}
      </div>
      <Line width="35%" height={12} />
    </section>
  );
}

function Distribution({ total = false }: { total?: boolean }) {
  return (
    <div className="maintenance-loading-distribution-panel">
      <Line width="50%" height={20} />
      {total ? (
        <div className="maintenance-loading-total">
          <Line width="55%" />
          <Line width={48} height={28} />
        </div>
      ) : (
        <Line width="65%" height={12} />
      )}
      <div className="maintenance-loading-distribution">
        <Skeleton.Avatar active size={180} shape="circle" />
        <div className="maintenance-loading-legend">
          {[75, 90, 65, 80].map((width) => (
            <Line key={width} width={`${width}%`} height={14} />
          ))}
        </div>
      </div>
    </div>
  );
}

function TablePlaceholder({ columns, toolbar = false }: { columns: number; toolbar?: boolean }) {
  return (
    <section className="maintenance-loading-panel">
      <div className="maintenance-loading-heading">
        <Line width="30%" height={20} />
        {toolbar && <Line width={140} height={32} />}
      </div>
      <div className="maintenance-loading-table-scroll">
        <div className="maintenance-loading-table" style={{ minWidth: columns > 7 ? 1180 : 780 }}>
          {Array.from({ length: 6 }, (_, row) => (
            <div key={row} style={{ gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))` }}>
              {Array.from({ length: columns }, (_, column) => (
                <Line key={column} width={row ? '75%' : '60%'} height={row ? 16 : 12} />
              ))}
            </div>
          ))}
        </div>
      </div>
      <div className="maintenance-loading-pagination">
        <Line width={180} height={24} />
      </div>
    </section>
  );
}

export function MaintenancePageSkeleton({
  kind,
  view = 'general',
  isAdmin = false,
  announce = false,
}: {
  kind: 'corrective' | 'preventive' | 'machines';
  view?: string;
  isAdmin?: boolean;
  announce?: boolean;
}) {
  const machines = kind === 'machines';
  const corrective = kind === 'corrective';
  const title = machines
    ? 'máquinas'
    : corrective
      ? 'mantenimiento correctivo'
      : 'mantenimiento preventivo';
  return (
    <div
      className={`maintenance-loading maintenance-loading-${kind}`}
      role={announce ? 'status' : undefined}
      aria-live={announce ? 'polite' : undefined}
      aria-busy="true"
    >
      {announce && <span className="maintenance-loading-announcement">Cargando {title}…</span>}
      <div className="maintenance-loading-body" aria-hidden="true">
        <section className="maintenance-loading-panel maintenance-loading-filters">
          <div className="maintenance-loading-heading">
            <Line width={150} height={18} />
            <Line width={110} height={14} />
          </div>
          <div className="maintenance-loading-fields">
            {Array.from({ length: (machines ? 3 : 5) + Number(isAdmin) }, (_, index) => (
              <div key={index}>
                <Line width="45%" height={12} />
                <Line height={40} />
              </div>
            ))}
            <div className="maintenance-loading-reset">
              <Line width="85%" height={14} />
            </div>
          </div>
        </section>
        {corrective && (
          <div className="maintenance-loading-panel maintenance-loading-tabs">
            <Line width={65} height={18} />
            <Line width={75} height={18} />
          </div>
        )}
        {machines ? (
          <div className="maintenance-loading-inventory">
            <section className="maintenance-loading-panel">
              <Distribution total />
            </section>
            <section className="maintenance-loading-panel">
              <Distribution />
            </section>
          </div>
        ) : corrective && view === 'locacion' ? (
          <TablePlaceholder columns={5} />
        ) : (
          <div className="maintenance-loading-overview">
            <section className="maintenance-loading-panel maintenance-loading-summary">
              <Line width="45%" height={20} />
              <div className="maintenance-loading-metrics">
                {Array.from({ length: 6 }, (_, index) => (
                  <div key={index}>
                    <Line width="70%" height={13} />
                    <Line width="35%" height={30} />
                    <Line width="85%" height={12} />
                  </div>
                ))}
              </div>
            </section>
            <MonthlyChart />
          </div>
        )}
        <TablePlaceholder columns={machines ? 7 : corrective ? 9 : 10} toolbar={!corrective} />
      </div>
    </div>
  );
}
