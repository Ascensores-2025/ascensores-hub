import { Skeleton } from 'antd';
import { LoaderCircle } from 'lucide-react';
import { CorrectivePageSkeleton } from '../../features/corrective/correctiveLoading';
import { MaintenancePageSkeleton } from './maintenanceLoading';
import './viewLoadingBoundary.css';

const titles: Record<string, string> = {
  '/': 'Resumen',
  '/emergencias': 'Emergencias',
  '/preventivos': 'Mantenimiento preventivo',
  '/correctivos': 'Mantenimiento correctivo',
  '/maquinas': 'Máquinas',
  '/clientes': 'Clientes',
  '/usuarios': 'Usuarios y accesos',
};

function Line({ width = '100%', height = 16 }: { width?: string | number; height?: number }) {
  return <Skeleton.Input block active style={{ width, height, minWidth: 0 }} />;
}

export function PageLoadingSkeleton({ pathname, isAdmin }: { pathname: string; isAdmin: boolean }) {
  const dashboard = pathname === '/emergencias';
  const catalog = pathname === '/';
  return (
    <div className="page-loading-screen">
      <div className="page-loading-status" role="status" aria-live="polite">
        <LoaderCircle size={18} className="page-loading-spinner" aria-hidden="true" />
        <span>Cargando {titles[pathname] ?? 'vista'}…</span>
      </div>
      {pathname === '/correctivos' ? (
        <CorrectivePageSkeleton isAdmin={isAdmin} announce={false} />
      ) : pathname === '/preventivos' || pathname === '/maquinas' ? (
        <MaintenancePageSkeleton kind={pathname === '/maquinas' ? 'machines' : 'preventive'} isAdmin={isAdmin} />
      ) : pathname === '/usuarios' ? (
        <div className="page-loading-body users-loading" aria-hidden="true">
          <div className="users-loading-selector"><Line width="70px" height={12} /><Line height={32} /></div>
          <section className="page-loading-panel users-loading-banner">
            <Line width={44} height={44} /><div><Line width="85px" height={12} /><Line width="200px" height={16} /><Line width="140px" height={12} /></div>
          </section>
          <section className="page-loading-panel">
            <Line width="200px" height={20} /><Line width="300px" height={12} />
            <div className="page-loading-table">{Array.from({ length: 5 }, (_, row) => <div key={row}>{[70, 60, 70, 65, 70].map((width, column) => <Line key={column} width={`${width}%`} />)}</div>)}</div>
          </section>
        </div>
      ) : (
        <div className="page-loading-body" aria-hidden="true">
          {!dashboard && !catalog && (
            <div className="page-loading-title">
              <Line width="35%" height={24} />
              <Line width="55%" />
            </div>
          )}
          <section className="page-loading-panel">
            <Line width="30%" height={18} />
            <div className="page-loading-fields">
              {Array.from({ length: catalog ? (isAdmin ? 3 : 2) : isAdmin ? 6 : 5 }, (_, i) => (
                <div key={i}>
                  <Line width="45%" height={12} />
                  <Line height={40} />
                </div>
              ))}
            </div>
          </section>
          {(dashboard || catalog) && (
            <div className="page-loading-metrics">
              {[0, 1, 2, 3].map((i) => (
                <section className="page-loading-panel" key={i}>
                  <Line width="65%" height={13} />
                  <Line width="45%" height={28} />
                  <Line width="80%" height={12} />
                </section>
              ))}
            </div>
          )}
          {(dashboard || catalog) && (
            <div className="page-loading-charts">
              {[0, 1].map((i) => (
                <section className="page-loading-panel" key={i}>
                  <Line width="55%" height={20} />
                  <div className="page-loading-plot">
                    {[58, 95, 76, 136, 110, 155].map((height, j) => (
                      <div key={j}>
                        <Line height={height} />
                      </div>
                    ))}
                  </div>
                </section>
              ))}
            </div>
          )}
          <section className="page-loading-panel">
            <Line width="30%" height={20} />
            <div className="page-loading-table">
              {Array.from({ length: 5 }, (_, row) => (
                <div key={row}>
                  {[50, 75, 85, 65, 70].map((width, column) => (
                    <Line key={column} width={`${width}%`} />
                  ))}
                </div>
              ))}
            </div>
          </section>
        </div>
      )}
    </div>
  );
}
