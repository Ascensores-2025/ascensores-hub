import { Button, Descriptions, Modal, Pagination, Popover, Table } from 'antd';
import type { CorrectiveRequestProgress } from '../../api/correctiveContracts';
import { EmptyState } from '../../components/feedback/emptyState';
import { StatusBadge } from '../../components/feedback/statusBadge';
import { useScopedPage } from '../../hooks/useRemoteResource';
import { chartTokens } from '../../theme/chartTokens';
import { getMaintenanceStatusToken } from '../../theme/statusTokens';
import { formatDate, formatDateTime } from '../../utils/dateUtils';
import { requestCompletionHistory } from './correctiveRequestProgress';

const amountFormatter = new Intl.NumberFormat('es-PE', {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});
const monthLabels = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];

function unitLabel({ unidad, alias }: CorrectiveRequestProgress) {
  return alias ? `${unidad} · ${alias}` : unidad;
}

function quoteAmount(request: CorrectiveRequestProgress) {
  const amount = amountFormatter.format(Number(request.valor_venta));
  return request.moneda ? `${request.moneda} ${amount}` : `${amount} (sin moneda registrada)`;
}

interface ProgressPeriod {
  periods: string[];
  lastMonth: string;
}

function WorkProgress({ request, periods, lastMonth }: ProgressPeriod & {
  request: CorrectiveRequestProgress;
}) {
  const { total_correctivos: total } = request;
  const history = requestCompletionHistory(request.trabajos ?? [], periods, lastMonth);
  return (
    <div className="corrective-request-progress">
      <strong>{history.accumulated} de {total} finalizados acumulados</strong>
      <div className="corrective-request-timeline" role="list" aria-label="Finalizados por mes">
        {history.timeline.map(({ period, completion, selected }) => {
          const label = period.split('-').reverse().join('/');
          const detail = completion
            ? `${completion.total} ${completion.total === 1 ? 'finalizado' : 'finalizados'}`
            : 'Sin finalizaciones';
          const description = `${label} · ${detail}${selected ? ' · Período seleccionado' : ''}`;
          const states = completion ? [...completion.states] : [];
          const statusDescription = states.map(([status, count]) => `${status || 'Sin estado'}: ${count}`).join(', ');
          const completedColor = selected ? chartTokens.blue : chartTokens.columnContext;
          const segment = (
            <span
              key={period}
              className={`corrective-request-month${selected ? ' is-selected' : ''}`}
              role="listitem"
              tabIndex={completion ? 0 : undefined}
              aria-label={statusDescription ? `${description} · ${statusDescription}` : description}
            >
              {selected && completion && (
                <span className="corrective-request-month-count" aria-hidden="true">{completion.total}</span>
              )}
              <span className="corrective-request-month-track" aria-hidden="true">
                {states.map(([status, count]) => (
                  <span
                    key={status}
                    style={{
                      flex: count,
                      backgroundColor: status === 'Completado'
                        ? completedColor
                        : getMaintenanceStatusToken(status).color,
                    }}
                  />
                ))}
              </span>
              <span className="corrective-request-month-label" aria-hidden="true">
                {monthLabels[Number(period.slice(5)) - 1]}
              </span>
            </span>
          );
          return completion ? (
            <Popover
              key={period}
              trigger={['hover', 'focus']}
              title={label}
              content={(
                <div className="corrective-request-month-details">
                  <strong>{detail}</strong>
                  {states.map(([status, count]) => (
                    <div key={status} className="corrective-request-month-state">
                      <StatusBadge status={status} maintenance />
                      <span>{count}</span>
                    </div>
                  ))}
                </div>
              )}
            >
              {segment}
            </Popover>
          ) : segment;
        })}
      </div>
      {history.earlier > 0 && (
        <span className="corrective-request-period-count">{history.earlier} antes de estos 12 meses</span>
      )}
    </div>
  );
}

export function CorrectiveRequestsTable({ requests, onOpen, periods }: Pick<ProgressPeriod, 'periods'> & {
  requests: CorrectiveRequestProgress[];
  onOpen: (id: number) => void;
}) {
  const pageSize = 3;
  const [page, setPage] = useScopedPage(JSON.stringify([periods, requests.map((request) => request.id_solicitud)]));
  const start = (page - 1) * pageSize;
  const visibleRequests = requests.slice(start, start + pageSize);
  return (
    <>
      {requests.length ? (
        <>
          <div role="table" aria-label="Negociaciones">
            <div role="row" className="corrective-request-row corrective-request-header">
              <span role="columnheader">Negociación</span>
              <span role="columnheader">Máquina</span>
              <span role="columnheader">Fecha de autorización</span>
              <span role="columnheader">Total cotizado</span>
            </div>
            {visibleRequests.map((request) => (
              <div role="row" className="corrective-request-row" key={request.id_solicitud}>
                <div role="cell" className="corrective-request-identity">
                  <Button type="link" className="corrective-request-link" onClick={() => onOpen(request.id_solicitud)}>
                    {request.numero_solicitud}
                  </Button>
                </div>
                <div role="cell" className="corrective-request-machine">
                  <span>{request.unidad}</span>
                  {request.alias && request.alias !== request.unidad && <small>{request.alias}</small>}
                </div>
                <div role="cell" className="corrective-request-date">
                  {request.fecha_autorizacion && (
                    <time dateTime={request.fecha_autorizacion}>{formatDate(request.fecha_autorizacion)}</time>
                  )}
                </div>
                <div role="cell" className="corrective-request-quote">{quoteAmount(request)}</div>
              </div>
            ))}
          </div>
          {requests.length > pageSize && (
            <div className="corrective-request-pagination">
              <span>{start + 1}–{start + visibleRequests.length} de {requests.length} solicitudes</span>
              <Pagination
                aria-label="Páginas de solicitudes"
                size="small"
                current={page}
                pageSize={pageSize}
                total={requests.length}
                showSizeChanger={false}
                onChange={setPage}
              />
            </div>
          )}
        </>
      ) : (
        <EmptyState title="Sin solicitudes en el período" />
      )}
    </>
  );
}

export function CorrectiveRequestDialog({ request, onClose, periods, lastMonth }: ProgressPeriod & {
  request?: CorrectiveRequestProgress;
  onClose: () => void;
}) {
  const orderedWork = (request?.trabajos ?? []).map((work, index) => ({
    ...work,
    order: work.fecha_salida ? index + 1 : null,
  }));
  return (
    <Modal
      open={Boolean(request)}
      title={request ? `Solicitud ${request.numero_solicitud}` : 'Solicitud'}
      onCancel={onClose}
      footer={null}
    >
      {request && (
        <>
          <Descriptions
            column={{ xs: 1, sm: 2 }}
            items={[
              { key: 'unidad', label: 'Máquina', children: unitLabel(request) },
              { key: 'estado', label: 'Estado de la solicitud', children: request.estado_solicitud },
              { key: 'fecha', label: 'Fecha de solicitud', children: formatDateTime(request.fecha_solicitud) },
              {
                key: 'autorizacion',
                label: 'Autorización',
                children: request.fecha_autorizacion ? formatDateTime(request.fecha_autorizacion) : 'Sin autorización',
              },
              { key: 'monto', label: 'Total cotizado', children: quoteAmount(request) },
              {
                key: 'avance', label: 'Avance acumulado', span: 'filled',
                children: <WorkProgress request={request} periods={periods} lastMonth={lastMonth} />,
              },
              {
                key: 'descripcion', label: 'Descripción', span: 'filled',
                children: <span className="corrective-request-description">{request.descripcion ?? '—'}</span>,
              },
            ]}
          />
          <h3 className="corrective-request-work-title">Trabajos de la solicitud</h3>
          <Table
            className="compact-table-typography"
            size="small"
            rowKey="id_mantenimiento"
            dataSource={orderedWork}
            pagination={orderedWork.length > 8 ? { pageSize: 8, showSizeChanger: false, size: 'small' } : false}
            columns={[
              { title: 'N.º', key: 'orden', render: (_, work) => work.order ?? '—' },
              { title: 'Tarea', key: 'tarea', render: (_, work) => work.nro_tarea ?? work.numero_registro },
              {
                title: 'Finalización', key: 'fecha_salida',
                render: (_, work) => work.fecha_salida ? formatDateTime(work.fecha_salida) : 'Sin finalizar',
              },
            ]}
          />
        </>
      )}
    </Modal>
  );
}
