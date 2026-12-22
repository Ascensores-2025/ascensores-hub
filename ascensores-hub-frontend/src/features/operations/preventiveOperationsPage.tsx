import { useRemoteResource, useScopedPage } from '../../hooks/useRemoteResource';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Alert, Button, DatePicker, Grid, Input, Tooltip } from 'antd';
import type { Dayjs } from 'dayjs';
import { FilterField, FilterGrid, FilterSelect } from '../../components/filters/filterControls';
import { PeriodPicker } from '../../components/filters/periodPicker';
import { StatusBadge } from '../../components/feedback/statusBadge';
import { StatusFilter } from '../../components/filters/statusFilter';
import { DataTable, type ColumnaDatos } from '../../components/data/dataTable';
import { ExportButton } from '../../components/data/exportButton';
import { CertificateAction } from '../../components/data/certificateAction';
import { useDashboardFilters } from '../../hooks/useDashboardFilters';
import { useViewState } from '../../hooks/useViewState';
import { portalRepository, preventiveParams, type PreventiveQuery, type PreventiveRecord } from '../../api/portalRepository';
import type { Sesion } from '../../types/modelosDominio';
import type { Maquina } from '../../types/modelosDominio';
import { selectedPeriods } from '../../utils/periodFilters';
import { formatDateTime } from '../../utils/dateUtils';
import { downloadPreventiveReport } from '../../api/portalDownloads';
import { EquipmentHistoryDialog } from '../elevators/components/equipmentHistoryDialog';
import { machineStatus } from '../elevators/utils/machineStatus';
import { createDebouncedCall } from '../../utils/asyncRequest';
import { ServiceCertificateDialog } from '../../components/data/serviceCertificateDialog';
import type { FilterValue } from 'antd/es/table/interface';
import { PreventiveSummary as PreventiveSummaryCard } from './preventiveSummary';
import { PreventiveCharts } from './preventiveCharts';
import './operations.css';

const listValue = (value: string | string[]) => Array.isArray(value) ? value : value ? [value] : [];
const prettyDate = (value: string | null) => value ? formatDateTime(value) : 'No disponible';

export function PreventiveOperationsPage({ session }: { session: Sesion }) {
  const { md: wideEnoughForFixedActions } = Grid.useBreakpoint();
  const { filters, setFilter, resetFilters } = useDashboardFilters();
  const currentPeriod = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Lima', year: 'numeric', month: '2-digit' }).format(new Date());
  const [machineIds, setMachineIds] = useViewState<string[]>('preventiveMachineIds', []);
  const validMachineSelection = Array.isArray(machineIds) ? machineIds : [];
  const [dateRange, setDateRange] = useState<[Dayjs | null, Dayjs | null] | null>(null);
  const [technician, setTechnician] = useState('');
  const [supervisor, setSupervisor] = useState('');
  const [query, setQuery] = useState('');
  const [columnFilters, setColumnFilters] = useViewState<Record<string, FilterValue | null>>('preventiveColumnFilters', {});
  const activeColumnFilters = columnFilters && typeof columnFilters === 'object' ? columnFilters : {};
  const [debouncedQuery, setDebouncedQuery] = useState('');
  const [sortKey, setSortKey] = useState('numero_registro');
  const [sortOrder, setSortOrder] = useState<'ascend' | 'descend'>('descend');
  const [pageSize, setPageSize] = useState(24);
  const [retry, setRetry] = useState(0);
  const [exporting, setExporting] = useState(false);
  const [exportError, setExportError] = useState(false);
  const [selectedEquipment, setSelectedEquipment] = useState<Maquina | null>(null);
  const [selectedPreventiveRows, setSelectedPreventiveRows] = useState<PreventiveRecord[]>([]);
  const [certificate, setCertificate] = useState<PreventiveRecord | null>(null);
  const [filtersHidden, setFiltersHidden] = useViewState('filtersHidden', false);
  const periodSelection = filters.mes || currentPeriod;
  const periods = selectedPeriods(periodSelection);
  const currentYear = Number(currentPeriod.slice(0, 4));
  const years = [currentYear - 1, currentYear];
  const localIds = listValue(filters.locacion).map(Number).filter(Number.isFinite);
  const selectedMachines = validMachineSelection.map(Number).filter(Number.isFinite);
  const requestedClient = session.rol === 'Cliente' ? session.idCliente : filters.idCliente;
  const panelQuery = preventiveParams({
    cliente_ids: requestedClient ? [Number(requestedClient)] : [],
    local_ids: localIds, periodos: periods, years,
  });
  const dashboard = useRemoteResource(portalRepository.cargarPanelPreventivos, panelQuery, retry);
  const metadata = dashboard.data?.filtros ?? null;
  const clientOptions = metadata?.clientes ?? [];
  const clientId = dashboard.data?.cliente_id;
  const clientIdQuery = clientId == null ? [] : [clientId];
  const paginationKey = JSON.stringify([requestedClient, localIds.join(','), selectedMachines.join(','), periods.join(','), listValue(filters.estado).join(','), debouncedQuery, activeColumnFilters.numero_registro?.join(','), activeColumnFilters.servicio?.join(','), technician, supervisor, dateRange?.[0]?.valueOf(), dateRange?.[1]?.valueOf()]);
  const [page, setPage] = useScopedPage(paginationKey);
  const tableQuery = useMemo<PreventiveQuery>(() => ({
    cliente_ids: clientIdQuery,
    local_ids: localIds,
    maquina_ids: selectedMachines,
    periodos: periods,
    estados: listValue(filters.estado),
    q: debouncedQuery || undefined,
    nro_tarea: String(activeColumnFilters.numero_registro?.[0] ?? '') || undefined,
    servicio: String(activeColumnFilters.servicio?.[0] ?? '') || undefined,
    tecnico: technician || undefined,
    supervisor: supervisor || undefined,
    fecha_desde: dateRange?.[0]?.format('YYYY-MM-DD'),
    fecha_hasta: dateRange?.[1]?.format('YYYY-MM-DD'),
    sort_by: sortKey,
    sort_order: sortOrder === 'ascend' ? 'asc' : 'desc',
    limit: pageSize,
    offset: (page - 1) * pageSize,
  }), [clientIdQuery.join(','), localIds.join(','), selectedMachines.join(','), periods.join(','), listValue(filters.estado).join(','), debouncedQuery, activeColumnFilters.numero_registro?.join(','), activeColumnFilters.servicio?.join(','), technician, supervisor, dateRange?.[0]?.valueOf(), dateRange?.[1]?.valueOf(), sortKey, sortOrder, page, pageSize]);
  const exportQuery = useMemo(() => ({ ...tableQuery, limit: undefined, offset: undefined }), [tableQuery]);
  useEffect(() => {
    const debounce = createDebouncedCall(setDebouncedQuery, 300);
    debounce(query.trim());
    return debounce.cancel;
  }, [query]);
  useEffect(() => {
    if (!metadata) return;
    const validLocals = new Set(metadata.locaciones.map((local) => String(local.id_local)));
    const nextLocals = listValue(filters.locacion).filter((id) => validLocals.has(id));
    if (nextLocals.length !== listValue(filters.locacion).length) setFilter('locacion', nextLocals);
    const validStatuses = new Set(metadata.estados);
    const nextStatuses = listValue(filters.estado).filter((status) => validStatuses.has(status));
    if (nextStatuses.length !== listValue(filters.estado).length) setFilter('estado', nextStatuses);
    const validPeriods = periods.filter((period) => (period === currentPeriod || (metadata.anios.includes(Number(period.slice(0, 4))) && metadata.meses.includes(Number(period.slice(5, 7))))));
    if (validPeriods.length !== periods.length) setFilter('mes', validPeriods);
    setMachineIds((current) => (Array.isArray(current) ? current : []).filter((id) => metadata.maquinas.some((machine) => machine.id === id)));
  }, [metadata]);

  const initialPageQuery = preventiveParams({
    cliente_ids: clientIdQuery, local_ids: localIds, periodos: periods,
    sort_by: 'numero_registro', sort_order: 'desc', limit: 24, offset: 0,
  });
  const needsTablePage = preventiveParams(tableQuery) !== initialPageQuery;
  const table = useRemoteResource(
    portalRepository.paginarPreventivos, tableQuery, retry, clientId != null && needsTablePage,
  );
  const pageData = clientId != null && needsTablePage ? table.data : dashboard.data?.pagina ?? null;
  const summary = dashboard.data?.resumen;
  const tableError = table.error;
  const locationOptions = metadata?.locaciones.map((local) => ({ value: String(local.id_local), label: local.nombre })) ?? [];
  const machineOptions = metadata?.maquinas.filter((machine) => !localIds.length || localIds.includes(machine.id_local)).map((machine) => ({ value: machine.id, label: `${machine.codigo} Â· ${machine.nombre}` })) ?? [];
  const pageRows = pageData?.items ?? [];
  const metadataMachine = (row: PreventiveRecord) => metadata?.maquinas.find((machine) => Number(machine.id) === row.maquina_pk);
  const openEquipment = (row: PreventiveRecord) => {
    const machine = metadataMachine(row);
    const local = metadata?.locaciones.find((item) => item.id_local === row.id_local);
    const client = metadata?.clientes.find((item) => item.id === row.cliente_id);
    if (!machine) return;
    setSelectedPreventiveRows(pageRows.filter((item) => item.maquina_pk === row.maquina_pk));
    setSelectedEquipment({
      id: machine.id, codigo: machine.codigo, nombre: row.maquina || machine.nombre,
      marca: machine.marca ?? '', modelo: machine.modelo ?? '', categoria: machine.tipo_maquina ?? undefined,
      capacidadKg: machine.capacidad_carga ?? undefined, capacidadPersonas: machine.pasajeros ?? undefined,
      anioInstalacion: machine.anio_instalacion ?? undefined,
      locacion: local?.nombre ?? row.local, idCliente: String(client?.id ?? row.cliente_id),
      estado: machineStatus(machine.estado_maquina) as Maquina['estado'], ultimoMantenimiento: '',
    });
  };
  const doExport = async (kind: 'excel' | 'pdf') => {
    setExporting(true); setExportError(false);
    try {
      await downloadPreventiveReport(exportQuery, kind === 'excel' ? 'xlsx' : 'pdf');
    } catch { setExportError(true); }
    finally { setExporting(false); }
  };
  const onTableChange = useCallback((nextPage: number, nextSize: number, nextSort: string, nextOrder: 'ascend' | 'descend' | null, nextFilters: Record<string, FilterValue | null>) => {
    if (nextSize !== pageSize) { setPageSize(nextSize); setPage(1); } else setPage(nextPage);
    setSortKey(nextSort || 'numero_registro');
    setSortOrder(nextOrder ?? 'descend');
    setColumnFilters(nextFilters);
  }, [pageSize, setColumnFilters]);
  const clearAll = () => { resetFilters(); setFilter('mes', [currentPeriod]); setMachineIds([]); setDateRange(null); setTechnician(''); setSupervisor(''); setQuery(''); setColumnFilters({}); setPage(1); };
  const rowsColumns: ColumnaDatos<PreventiveRecord>[] = [
    { key: 'numero_registro', label: 'N°', width: 82, filterable: true, render: (row: PreventiveRecord) => row.nro_tarea ?? '—' },
    { key: 'fecha_llegada', label: <span className="maintenance-cell-stack"><span>Inicio</span><span>Finalizado</span></span>, width: 170, filterActive: !!dateRange?.some(Boolean), filterDropdown: <div className="data-table-filter-dropdown" onKeyDown={(event) => event.stopPropagation()}><DatePicker.RangePicker showTime value={dateRange} onChange={setDateRange} placeholder={['Fecha desde', 'Fecha hasta']} /></div>, render: (row: PreventiveRecord) => <span className="maintenance-cell-stack"><span>{prettyDate(row.fecha_llegada ?? row.fecha_prog_inicio)}</span><span>{prettyDate(row.fecha_salida ?? row.fecha_prog_fin)}</span></span> },
    { key: 'servicio', label: 'Servicio', width: 180, filterable: true, render: (row: PreventiveRecord) => { const service = row.observacion ?? row.tipo_mantenimiento ?? '—'; return <Tooltip title={service}><span className="preventive-service-text" tabIndex={0}>{service}</span></Tooltip>; } },
    { key: 'local', label: 'Locación', width: 140 },
    { key: 'maquina', label: <span className="maintenance-cell-stack preventive-machine-centered"><span>Máquina</span><span>Alias</span></span>, width: 155, render: (row: PreventiveRecord) => <span className="maintenance-cell-stack preventive-machine-centered"><Button type="link" size="small" onClick={() => openEquipment(row)}>{row.unidad}</Button><span>{row.maquina !== row.unidad ? row.maquina : '—'}</span></span> },
    { key: 'estado', label: 'Estado', width: 145, render: (row: PreventiveRecord) => <StatusBadge maintenance status={row.estado ?? ''} /> },
    { key: 'tecnico', label: <span className="maintenance-cell-stack"><span>Técnico</span><span>Supervisor</span></span>, width: 150, filterActive: !!(technician || supervisor), filterDropdown: <div className="data-table-filter-dropdown" onKeyDown={(event) => event.stopPropagation()}><Input aria-label="Técnico" placeholder="Técnico" allowClear value={technician} onChange={(event) => setTechnician(event.target.value)} /><Input aria-label="Supervisor" placeholder="Supervisor" allowClear value={supervisor} onChange={(event) => setSupervisor(event.target.value)} /><Button size="small" onClick={() => { setTechnician(''); setSupervisor(''); }}>Limpiar</Button></div>, render: (row: PreventiveRecord) => <span className="maintenance-cell-stack maintenance-people"><span>{row.tecnico ?? '—'}</span><span>{row.supervisor ?? '—'}</span></span> },
    { key: 'actions', label: 'Acciones', width: 125, fixed: wideEnoughForFixedActions ? 'right' : undefined, render: (row) => row.nro_tarea == null ? null : <CertificateAction reference={row.nro_tarea} onClick={() => setCertificate(row)} /> },
  ];
  if (dashboard.error) return <Alert type="error" showIcon title="No se pudo cargar el panel de preventivos." action={<Button onClick={() => setRetry((v) => v + 1)}>Reintentar</Button>} />;
  return <div className="operations-page operations-preventive">
    <section className="operations-filters shared-filter-scope maintenance-filter-panel" aria-label="Filtros de actividades">
      <header className="operations-filters-header maintenance-filter-header"><h2>Periodo y equipos</h2><Button type="text" onClick={() => setFiltersHidden(!filtersHidden)}>{filtersHidden ? 'Mostrar filtros' : 'Ocultar filtros'}</Button></header>
      {!filtersHidden && <FilterGrid className="maintenance-filter-row" role="group" aria-label="Periodo y equipos">
        {session.rol === 'Administrador' && <FilterField label="Cliente" className="operations-filter-field maintenance-filter-field"><FilterSelect aria-label="Cliente" value={clientId == null ? filters.idCliente : String(clientId)} showSearch optionFilterProp="label" onChange={(value) => setFilter('idCliente', value)} options={clientOptions.map((client) => ({ value: String(client.id), label: client.nombre }))} /></FilterField>}
        <FilterField label="Periodo" className="operations-filter-field maintenance-filter-field"><PeriodPicker value={periodSelection} onChange={(value) => setFilter('mes', value)} disabled={dashboard.loading || !metadata?.disponibilidad.periodos} allowedYears={metadata ? [...new Set([...metadata.anios, Number(currentPeriod.slice(0, 4))])] : undefined} /></FilterField>
        <FilterField label="Locación" className="operations-filter-field maintenance-filter-field"><FilterSelect aria-label="Locación" mode="multiple" value={listValue(filters.locacion)} onChange={(value: string[]) => setFilter('locacion', value)} options={locationOptions} placeholder="Todas las locaciones" /></FilterField>
        <StatusFilter maintenance value={filters.estado} options={metadata?.estados ?? []} onChange={(value) => setFilter('estado', value)} className="operations-filter-field maintenance-filter-field" />
      <FilterField label="Máquina" className="operations-filter-field maintenance-filter-field"><FilterSelect aria-label="Máquina" mode="multiple" showSearch optionFilterProp="label" value={validMachineSelection} onChange={setMachineIds} options={machineOptions} placeholder="Todas las máquinas" /></FilterField>
        <FilterField label="Buscar registro" className="operations-filter-field maintenance-filter-field"><Input allowClear aria-label="Buscar registro" placeholder="Número, servicio, máquina o local" value={query} onChange={(event) => setQuery(event.target.value)} /></FilterField>
        <Button className="operations-reset maintenance-filter-reset" onClick={clearAll}>Restablecer filtros</Button>
      </FilterGrid>}
    </section>
    {summary && <div className="maintenance-overview-row">
      <PreventiveSummaryCard summary={summary} />
      <PreventiveCharts summary={summary} currentPeriod={currentPeriod} onMonth={(period) => setFilter('mes', period)} />
    </div>}
    <section className="operations-table compact-detail-panel">
      <div className="operations-table-heading"><h2>Plan de mantenimiento</h2><ExportButton disabled={exporting || !pageData?.total} onExcel={() => void doExport('excel')} onPdf={() => void doExport('pdf')} /></div>
      {exportError && <Alert type="error" showIcon title="No se pudo exportar el conjunto filtrado. No se descargó ningún archivo." action={<Button onClick={() => void doExport('excel')}>Reintentar Excel</Button>} />}
      {tableError ? <Alert type="error" showIcon title="No se pudieron cargar los mantenimientos." action={<Button onClick={() => setRetry((v) => v + 1)}>Reintentar</Button>} /> : pageData === null ? <p role="status">Cargando actividades...</p> : <DataTable<PreventiveRecord> minWidth={1450} rows={pageRows} columns={rowsColumns} getRowId={(row) => String(row.id_mantenimiento)} emptyTitle="Sin mantenimientos registrados" emptyMessage="Los mantenimientos aparecerán aquí cuando se registren." serverPagination={{ current: page, pageSize, total: pageData.total, sortKey, sortOrder, sortableKeys: ['numero_registro', 'servicio', 'cliente', 'local', 'maquina', 'estado', 'tecnico', 'supervisor'], onChange: onTableChange }} />}
    </section>
    <ServiceCertificateDialog dataset="preventivos" taskNumber={certificate?.nro_tarea ?? undefined} onClose={() => setCertificate(null)} />
    <EquipmentHistoryDialog maquinas={selectedEquipment} llamadas={[]} mantenimientosPreventivos={[]} preventivosActuales={selectedPreventiveRows} onClose={() => { setSelectedEquipment(null); setSelectedPreventiveRows([]); }} />
  </div>;
}

