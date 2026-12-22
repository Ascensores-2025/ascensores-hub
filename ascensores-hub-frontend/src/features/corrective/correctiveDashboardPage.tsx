import { useRemoteResource, useScopedPage } from '../../hooks/useRemoteResource';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { useOutletContext } from 'react-router-dom';
import { Alert, Button, DatePicker, Grid, Input, Modal, Table, Tabs } from 'antd';
import type { FilterValue } from 'antd/es/table/interface';
import type { Dayjs } from 'dayjs';
import { ArrowDown, ChevronDown, ChevronUp, RotateCcw } from 'lucide-react';
import { CertificateAction } from '../../components/data/certificateAction';
import { StatusBadge } from '../../components/feedback/statusBadge';
import { FilterGrid, FilterField, FilterSelect } from '../../components/filters/filterControls';
import { PeriodPicker } from '../../components/filters/periodPicker';
import { StatusFilter } from '../../components/filters/statusFilter';
import { DataTable, type ColumnaDatos } from '../../components/data/dataTable';
import { ServiceCertificateDialog } from '../../components/data/serviceCertificateDialog';
import { useDashboardFilters } from '../../hooks/useDashboardFilters';
import { useViewState } from '../../hooks/useViewState';
import { usePageLoading } from '../../hooks/usePageLoading';
import { periodLabel, selectedPeriods } from '../../utils/periodFilters';
import { formatDateTime } from '../../utils/dateUtils';
import { portalRepository } from '../../api/portalRepository';
import {
  correctiveParams,
  type CorrectiveQuery,
  type CorrectiveRecord,
  type CorrectiveSummary as Summary,
} from '../../api/correctiveContracts';
import type { Sesion } from '../../types/modelosDominio';
import { CorrectiveQuoteAmounts, CorrectiveSummary } from './correctiveSummary';
import { CorrectiveCharts } from './correctiveCharts';
import { CorrectiveRequestDialog, CorrectiveRequestsTable } from './correctiveRequests';
import { CorrectivePageSkeleton } from './correctiveLoading';
import '../operations/operations.css';
import './correctiveDashboard.css';
const list = (value: string | string[]) => (Array.isArray(value) ? value : value ? [value] : []);
const date = (value: string | null) => (value ? formatDateTime(value) : 'No disponible');
export function CorrectiveDashboardPage({ session }: { session: Sesion }) {
  const { filters, setFilter, resetFilters } = useDashboardFilters();
  const { md: wideEnoughForFixedActions, sm: wideEnoughForOpenFilters } = Grid.useBreakpoint();
  const currentPeriod = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Lima',
    year: 'numeric',
    month: '2-digit',
  }).format(new Date());
  const [initialized, setInitialized] = useState(false);
  const [machineIds, setMachineIds] = useState<string[]>([]);
  const [technician, setTechnician] = useState('');
  const [supervisor, setSupervisor] = useState('');
  const [dateRange, setDateRange] = useState<[Dayjs | null, Dayjs | null] | null>(null);
  const [query, setQuery] = useState('');
  const [debounced, setDebounced] = useState('');
  const [columnFilters, setColumnFilters] = useState<Record<string, FilterValue | null>>({});
  const [pageSize, setPageSize] = useState(24);
  const [sortKey, setSortKey] = useState('nro_tarea');
  const [sortOrder, setSortOrder] = useState<'ascend' | 'descend'>('descend');
  const [retry, setRetry] = useState(0);
  const [selected, setSelected] = useState<CorrectiveRecord | null>(null);
  const [negotiationsOpen, setNegotiationsOpen] = useState(false);
  const [requestId, setRequestId] = useState<number | null>(null);
  const [savedTab, setActiveTab] = useViewState('corrective:dashboard-tab', 'general');
  const activeTab = savedTab === 'locacion' ? savedTab : 'general';
  const [filtersHiddenPreference, setFiltersHidden] = useViewState<boolean | null>('corrective:filters-hidden', null);
  const filtersHidden = filtersHiddenPreference ?? wideEnoughForOpenFilters === false;
  const { setResumenEsBcp } = useOutletContext<{ setResumenEsBcp: (value: boolean) => void }>();
  useEffect(() => {
    resetFilters();
    setInitialized(true);
  }, [resetFilters]);
  useEffect(() => {
    const timer = setTimeout(() => setDebounced(query.trim()), 300);
    return () => clearTimeout(timer);
  }, [query]);
  const locals = list(filters.locacion).map(Number).filter(Number.isFinite);
  const periodSelection = filters.mes || currentPeriod;
  const periods = selectedPeriods(periodSelection);
  const lastProgressMonth = periods.at(-1) ?? currentPeriod;
  const statuses = list(filters.estado);
  const summaryQuery = useMemo<CorrectiveQuery>(
    () => ({
      local_ids: locals,
      periodos: periods,
      maquina_ids: machineIds.map(Number).filter(Number.isFinite),
    }),
    [locals.join(','), periods.join(','), machineIds.join(',')],
  );
  const requestedClient = session.rol === 'Cliente' ? session.idCliente : filters.idCliente;
  const dashboardQuery = correctiveParams({
    ...summaryQuery,
    cliente_ids: requestedClient ? [Number(requestedClient)] : [],
  });
  const dashboard = useRemoteResource(portalRepository.cargarPanelCorrectivos, dashboardQuery, retry, initialized);
  const metadata = dashboard.data?.filtros ?? null;
  const activeClient = dashboard.data?.cliente_id;
  const client = String(activeClient ?? '');
  const requestInSummary = dashboard.data?.resumen.solicitudes?.find((request) => request.id_solicitud === requestId);
  useEffect(() => {
    setResumenEsBcp(
      metadata?.clientes.some((c) => c.id === activeClient && c.numero_documento === '20100047218') ?? false,
    );
  }, [metadata, activeClient, setResumenEsBcp]);
  const paginationKey = JSON.stringify([
    requestedClient,
    locals.join(','),
    periods.join(','),
    machineIds.join(','),
    statuses.join(','),
    debounced,
    columnFilters.nro_tarea?.join(','),
    columnFilters.trabajo?.join(','),
    technician,
    supervisor,
    dateRange,
  ]);
  const [page, setPage] = useScopedPage(paginationKey);
  const taskFilter = String(columnFilters.nro_tarea?.[0] ?? '').trim();
  const searchAllPeriods = /^\d+$/.test(taskFilter) || /^\d+$/.test(debounced);
  const tableQuery = useMemo<CorrectiveQuery>(
    () => ({
      ...summaryQuery,
      periodos: searchAllPeriods ? undefined : summaryQuery.periodos,
      cliente_ids: activeClient == null ? [] : [activeClient],
      estados: statuses,
      q: debounced || undefined,
      nro_tarea: taskFilter || undefined,
      trabajo: String(columnFilters.trabajo?.[0] ?? '') || undefined,
      tecnico: technician || undefined,
      supervisor: supervisor || undefined,
      fecha_desde: dateRange?.[0]?.format('YYYY-MM-DD'),
      fecha_hasta: dateRange?.[1]?.format('YYYY-MM-DD'),
      sort_by: sortKey,
      sort_order: sortOrder === 'ascend' ? 'asc' : 'desc',
      limit: pageSize,
      offset: (page - 1) * pageSize,
    }),
    [
      summaryQuery,
      activeClient,
      statuses.join(','),
      debounced,
      searchAllPeriods,
      taskFilter,
      columnFilters.trabajo,
      technician,
      supervisor,
      dateRange,
      sortKey,
      sortOrder,
      page,
      pageSize,
    ],
  );
  useEffect(() => {
    setSelected(null);
    setRequestId(null);
  }, [paginationKey]);
  const initialPageQuery = correctiveParams({
    ...summaryQuery, cliente_ids: tableQuery.cliente_ids,
    sort_by: 'nro_tarea', sort_order: 'desc', limit: 24, offset: 0,
  });
  const needsTablePage = activeClient != null && correctiveParams(tableQuery) !== initialPageQuery;
  const table = useRemoteResource(
    portalRepository.paginarCorrectivos, tableQuery, retry, needsTablePage,
  );
  const pageData = needsTablePage ? table.data : dashboard.data?.pagina ?? null;
  const tableError = table.error;
  useEffect(() => {
    if (!metadata) return;
    setMachineIds((ids) =>
      ids.filter((id) =>
        metadata.maquinas.some(
          (m) => m.id === id && (!locals.length || locals.includes(m.id_local)),
        ),
      ),
    );
  }, [metadata, locals.join(',')]);
  usePageLoading(!initialized || dashboard.loading);
  const clear = () => {
    resetFilters();
    setMachineIds([]);
    setDateRange(null);
    setTechnician('');
    setSupervisor('');
    setQuery('');
    setDebounced('');
    setColumnFilters({});
    setPage(1);
    setSelected(null);
  };
  const changeTable = useCallback(
    (
      next: number,
      size: number,
      sort: string,
      order: 'ascend' | 'descend' | null,
      f: Record<string, FilterValue | null>,
    ) => {
      setPage(size !== pageSize ? 1 : next);
      setPageSize(size);
      setSortKey(sort || 'nro_tarea');
      setSortOrder(order ?? 'descend');
      setColumnFilters(f);
    },
    [pageSize],
  );
  const columns: ColumnaDatos<CorrectiveRecord>[] = [
    { key: 'nro_tarea', label: 'N°', width: 95, filterable: true, filterPlaceholder: 'Número de tarea', render: (r) => r.nro_tarea ?? '—' },
    { key: 'tipo_correctivo', label: 'Tipo correctivo', width: 150, render: (r) => <span className="corrective-work-text">{r.tipo_correctivo ?? '—'}</span> },
    {
      key: 'fecha_llegada',
      width: 160,
      label: (
        <span className="maintenance-cell-stack">
          <span>Inicio</span>
          <span>Finalizado</span>
        </span>
      ),
      filterActive: !!dateRange?.some(Boolean),
      filterDropdown: (
        <div className="data-table-filter-dropdown">
          <span>Fecha del período</span>
          <DatePicker.RangePicker
            value={dateRange}
            onChange={setDateRange}
            placeholder={['Desde', 'Hasta']}
          />
        </div>
      ),
      render: (r) => (
        <span className="maintenance-cell-stack maintenance-dates">
          <span>{date(r.fecha_llegada)}</span>
          <span>{r.fecha_salida ? date(r.fecha_salida) : 'No finalizado'}</span>
        </span>
      ),
    },
    { key: 'trabajo', width: 205, label: 'Trabajo correctivo', filterable: true,
      render: (r) => <span className="corrective-work-text">{r.trabajo ?? '—'}</span> },
    {
      key: 'local',
      width: 160,
      label: 'Sede',
      render: (r) => r.local ?? '—',
    },
    // La columna Monto queda suspendida hasta disponer de importes confiables.
    // { key: 'monto', width: 110, label: 'Monto', render: (row) => money.format(row.monto) },
    {
      key: 'maquina',
      width: 120,
      label: (
        <span className="maintenance-cell-stack">
          <span>Máquina</span>
          <span>Ubicación</span>
        </span>
      ),
      render: (r) => (
        <span className="maintenance-cell-stack maintenance-machine">
          <span>{r.unidad ?? '—'}</span>
          <small>{r.maquina ?? '—'}</small>
        </span>
      ),
    },
    {
      key: 'estado',
      width: 105,
      label: 'Estado',
      render: (r) => <span className="corrective-status-cell"><StatusBadge maintenance status={r.estado ?? ''} /></span>,
    },
    {
      key: 'tecnico',
      width: 200,
      label: (
        <span className="maintenance-cell-stack">
          <span>Técnico</span>
          <span>Supervisor</span>
        </span>
      ),
      filterActive: !!(technician || supervisor),
      filterDropdown: (
        <div className="data-table-filter-dropdown" onKeyDown={(e) => e.stopPropagation()}>
          <Input
            aria-label="Técnico"
            placeholder="Técnico"
            allowClear
            value={technician}
            onChange={(e) => setTechnician(e.target.value)}
          />
          <Input
            aria-label="Supervisor"
            placeholder="Supervisor"
            allowClear
            value={supervisor}
            onChange={(e) => setSupervisor(e.target.value)}
          />
          <Button
            size="small"
            onClick={() => {
              setTechnician('');
              setSupervisor('');
            }}
          >
            Limpiar
          </Button>
        </div>
      ),
      render: (r) => (
        <span className="maintenance-cell-stack maintenance-people">
          <span>{r.tecnico ?? '—'}</span>
          <span>{r.supervisor ?? '—'}</span>
        </span>
      ),
    },
    {
      key: 'actions',
      width: 120,
      fixed: wideEnoughForFixedActions ? 'right' : undefined,
      label: 'Acciones',
      render: (r) => r.nro_tarea == null ? null : <CertificateAction size="middle" reference={r.nro_tarea} onClick={() => setSelected(r)} />,
    },
  ];
  if (dashboard.error)
    return (
      <Alert
        type="error"
        title="No se pudo cargar el panel de correctivos."
        showIcon
        action={
          <Button onClick={() => setRetry((v) => v + 1)}>
            Reintentar
          </Button>
        }
      />
    );
  if (!dashboard.data)
    return <CorrectivePageSkeleton view={activeTab} isAdmin={session.rol === 'Administrador'} />;
  const clientOptions =
    dashboard.data.filtros.clientes.map((c) => ({ value: String(c.id), label: c.nombre }));
  const summary = dashboard.data.resumen;
  const clientName = clientOptions.find((option) => option.value === client)?.label;
  const siteColumns = [
    { title: 'Sede', dataIndex: 'local', key: 'local' },
    { title: 'Correctivos', dataIndex: 'total', key: 'total', width: 110 },
    ...(summary?.por_estado ?? []).map((status) => ({
      title: status.estado,
      key: String(status.id_estado_mantenimiento),
      width: 140,
      render: (_: unknown, row: Summary['por_sede'][number]) => {
        const count =
          row.por_estado.find((s) => s.id_estado_mantenimiento === status.id_estado_mantenimiento)
            ?.total ?? 0;
        return (
          <>
            <strong>{count}</strong>{' '}
            <span className="corrective-site-percentage">
              ({row.total ? Math.round((count / row.total) * 100) : 0}%)
            </span>
          </>
        );
      },
    })),
  ];
  // Columna suspendida por importes inciertos y detalle técnico pendiente.
  // { title: 'Monto total', dataIndex: 'monto', key: 'monto', width: 150, render: (value: number) => money.format(value) },
  // monto: rows.reduce((sum, row) => sum + row.monto, 0),
  return (
    <div className="operations-page operations-preventive operations-corrective">
      <section
        className="operations-filters shared-filter-scope maintenance-filter-panel"
        aria-label="Filtros de mantenimiento correctivo"
      >
        <header className="operations-filters-header maintenance-filter-header">
          <h2>Período y equipos</h2>
          <div className="corrective-filter-actions">
            <Button
              type="text"
              size="small"
              aria-expanded={!filtersHidden}
              aria-controls="corrective-filter-content"
              icon={filtersHidden ? <ChevronDown size={14} /> : <ChevronUp size={14} />}
              onClick={() => setFiltersHidden(!filtersHidden)}
            >
              {filtersHidden ? 'Mostrar filtros' : 'Ocultar filtros'}
            </Button>
            <Button type="link" size="small" href="#trabajos-correctivos" icon={<ArrowDown size={14} />}>
              Ver trabajos
            </Button>
          </div>
        </header>
        {filtersHidden && (
          <p className="corrective-filter-selection">
            {periodLabel(periodSelection)}{clientName && ` · ${clientName}`}
          </p>
        )}
        <div
          id="corrective-filter-content"
          className="operations-filter-content maintenance-filter-content"
          hidden={filtersHidden}
        >
          <FilterGrid
            className="maintenance-filter-row"
            role="group"
            aria-label="Período y equipos"
          >
            {session.rol === 'Administrador' && (
              <FilterField
                label="Cliente"
                className="operations-filter-field maintenance-filter-field maintenance-filter-client"
              >
                <FilterSelect
                  aria-label="Cliente"
                  showSearch
                  optionFilterProp="label"
                  value={client || undefined}
                  onChange={(value) => {
                    setSelected(null);
                    setFilter('idCliente', value);
                    setMachineIds([]);
                  }}
                  options={clientOptions}
                />
              </FilterField>
            )}
            <FilterField
              label="Período"
              className="operations-filter-field maintenance-filter-field"
            >
              <PeriodPicker
                value={periodSelection}
                onChange={(value) => setFilter('mes', value)}
                allowedYears={[
                  ...new Set([...(metadata?.anios ?? []), Number(currentPeriod.slice(0, 4))]),
                ]}
              />
            </FilterField>
            <FilterField
              label="Locación"
              className="operations-filter-field maintenance-filter-field"
            >
              <FilterSelect
                aria-label="Locación"
                mode="multiple"
                value={list(filters.locacion)}
                onChange={(v: string[]) => setFilter('locacion', v)}
                options={
                  metadata?.locaciones.map((l) => ({
                    value: String(l.id_local),
                    label: l.nombre,
                  })) ?? []
                }
                placeholder="Todas las locaciones"
              />
            </FilterField>
            <StatusFilter
              maintenance
              value={filters.estado}
              options={metadata?.estados ?? []}
              onChange={(v) => setFilter('estado', v)}
              className="operations-filter-field maintenance-filter-field"
            />
            <FilterField
              label="Máquina"
              className="operations-filter-field maintenance-filter-field"
            >
              <FilterSelect
                aria-label="Máquina"
                mode="multiple"
                showSearch
                optionFilterProp="label"
                value={machineIds}
                onChange={setMachineIds}
                options={(metadata?.maquinas ?? [])
                  .filter((m) => !locals.length || locals.includes(m.id_local))
                  .map((m) => ({ value: m.id, label: `${m.codigo} · ${m.nombre}` }))}
                placeholder="Todas las máquinas"
              />
            </FilterField>
            <FilterField
              label="Buscar registro"
              className="operations-filter-field maintenance-filter-field"
            >
              <Input
                allowClear
                aria-label="Buscar registro"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Tarea, solicitud, trabajo, máquina o sede"
              />
            </FilterField>
            <Button
              type="link"
              className="operations-reset maintenance-filter-reset"
              icon={<RotateCcw size={12} />}
              onClick={clear}
            >
              Restablecer filtros
            </Button>
          </FilterGrid>
        </div>
      </section>
      <Tabs
          className="corrective-dashboard-tabs"
          activeKey={activeTab}
          onChange={setActiveTab}
          items={[
            {
              key: 'general',
              label: 'General',
              children: (
                <div className="maintenance-overview-row">
                  <CorrectiveSummary summary={summary} onOpenNegotiations={() => setNegotiationsOpen(true)} />
                  <CorrectiveCharts
                    summary={summary}
                    onMonth={(month) => setFilter('mes', month)}
                  />
                </div>
              ),
            },
            {
              key: 'locacion',
              label: 'Por sede',
              children: (
                <div className="corrective-tab-panel corrective-site-row">
                  <section className="operations-table">
                    <div className="operations-table-heading">
                      <h2>Indicadores por sede</h2>
                    </div>
                    <div className="data-table">
                      <Table
                        size="small"
                        dataSource={summary.por_sede}
                        columns={siteColumns}
                        rowKey="id_local"
                        pagination={false}
                        scroll={{ x: 'max-content' }}
                      />
                    </div>
                  </section>
                </div>
              ),
            },
          ]}
      />
      <section
        id="trabajos-correctivos"
        className="operations-table compact-detail-panel"
        aria-labelledby="corrective-detail-title"
        tabIndex={-1}
      >
        <div className="operations-table-heading">
          <h2 id="corrective-detail-title">Trabajos correctivos</h2>
          {searchAllPeriods && periods.length > 0 && <span role="status">Búsqueda por número en todos los períodos</span>}
          <span className="corrective-detail-scroll-hint">Desliza la tabla para ver todas las columnas.</span>
        </div>
        {tableError ? (
          <Alert
            type="error"
            title="No se pudieron cargar los correctivos."
            showIcon
            action={<Button onClick={() => setRetry((v) => v + 1)}>Reintentar</Button>}
          />
        ) : (
          <DataTable<CorrectiveRecord>
            minWidth={1180}
            rows={pageData?.items ?? []}
            loading={pageData === null}
            columns={columns}
            getRowId={(r) => String(r.id_mantenimiento)}
            emptyTitle="Sin correctivos registrados"
            emptyMessage="Los trabajos aparecerán aquí cuando se registren."
            onResetFilters={clear}
            serverPagination={{
              current: page,
              pageSize,
              total: pageData?.total ?? 0,
              sortKey,
              sortOrder,
              filters: columnFilters,
              sortableKeys: [
                'nro_tarea',
                'trabajo',
                'local',
                'maquina',
                'estado',
                'tecnico',
                'supervisor',
              ],
              onChange: changeTable,
            }}
          />
        )}
      </section>
      <ServiceCertificateDialog
        dataset="correctivos"
        taskNumber={selected?.nro_tarea ?? undefined}
        onClose={() => setSelected(null)}
      />
      <Modal
        open={negotiationsOpen}
        title="Negociaciones del período"
        width={720}
        centered
        onCancel={() => setNegotiationsOpen(false)}
        footer={null}
        destroyOnHidden
      >
        <p className="corrective-negotiation-period">Período seleccionado <strong>{periodLabel(periodSelection, 'long')}</strong></p>
        <CorrectiveRequestsTable requests={summary.solicitudes ?? []} onOpen={setRequestId} periods={periods} />
        <div className="corrective-negotiation-total">
          <span>Total cotizado del período</span>
          <CorrectiveQuoteAmounts amounts={summary.total_cotizado} />
        </div>
      </Modal>
      <CorrectiveRequestDialog
        request={requestInSummary}
        onClose={() => setRequestId(null)}
        periods={periods}
        lastMonth={lastProgressMonth}
      />
    </div>
  );
}
