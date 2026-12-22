import { useLimaToday } from '../../hooks/useLimaToday';
import { useRemoteResource } from '../../hooks/useRemoteResource';
import { portalRepository } from '../../api/portalRepository';
import { machinesFromFilters } from '../../api/dashboardContracts';
import { MachineCallsChart } from '../../components/charts/machineCallsChart';
import { StatusFilter } from '../../components/filters/statusFilter';
import {
  FilterGrid,
  FilterField,
  FilterSelect,
  FilterInput,
} from '../../components/filters/filterControls';
import { PeriodPicker } from '../../components/filters/periodPicker';
import { ServiceCertificateDialog } from '../../components/data/serviceCertificateDialog';
import { usePageLoading } from '../../hooks/usePageLoading';
import { useViewState } from '../../hooks/useViewState';
import { ExportButton } from '../../components/data/exportButton';
import { MultipleFilter } from '../../components/filters/multipleFilter';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useLocation, useOutletContext } from 'react-router-dom';
import { Alert, Button, DatePicker, Grid, Popover, Spin } from 'antd';
import dayjs, { type Dayjs } from 'dayjs';
import { RotateCcw, Search, ChevronUp, ChevronDown } from 'lucide-react';
import { CertificateAction } from '../../components/data/certificateAction';
import type {
  Llamada,
  Maquina,
  MantenimientoPreventivo,
  Sesion,
} from '../../types/modelosDominio';
import { codigosReclamoFinal } from '../../types/modelosDominio';
import { StatusBadge } from '../../components/feedback/statusBadge';
import { DataTable } from '../../components/data/dataTable';
import { ExpandableText } from '../../components/data/expandableText';
import { ChartCard } from '../../components/charts/chartCard';
import { DailyCallsChart } from '../../components/charts/dailyCallsChart';
import { MonthlyCallsChart } from '../../components/charts/monthlyCallsChart';
import { CategoryDonutChart } from '../../components/charts/categoryDonutChart';
import { RankingBarChart } from '../../components/charts/rankingBarChart';
import { chartTokens } from '../../theme/chartTokens';
import { EquipmentHistoryDialog } from '../elevators/components/equipmentHistoryDialog';
import { downloadSelection, reportDownloadError } from '../../api/portalDownloads';
import { formatDate } from '../../utils/dateUtils';
import { emergencyStatus } from '../../utils/emergencyStatus';
import {
  countBy,
  concurrentMachines,
  dailyCounts,
  yearlyCounts,
  emergencyKpis,
  filterEmergencies,
  monthlySeries,
  matchesSelection,
  pendingOverviewFilters,
  type FiltrosSeleccionLlamadas,
} from './utils/emergencyAnalytics';
import './emergencyDashboard.css';
import './emergencyFilters.css';

const months = [
  'Enero',
  'Febrero',
  'Marzo',
  'Abril',
  'Mayo',
  'Junio',
  'Julio',
  'Agosto',
  'Septiembre',
  'Octubre',
  'Noviembre',
  'Diciembre',
];
const initialFilters = (): FiltrosSeleccionLlamadas => {
  return {
    anio: [],
    mes: [],
    dia: [],
    idCliente: '',
    locacion: [],
    idMaquina: [],
    estadoOperativo: [],
    tipo: [],
    grupo: [],
    subgrupo: [],
    elementoUtilizado: [],
    busqueda: '',
  };
};
const dateLabel = (year: number, month: number, day: number) =>
  new Intl.DateTimeFormat('es-PE', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    timeZone: 'America/Lima',
  }).format(new Date(Date.UTC(year, month - 1, day, 17)));
const timeFormatter = new Intl.DateTimeFormat('es-PE', {
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
  timeZone: 'America/Lima',
});
const timeLabel = (value: string) => {
  const date = new Date(value);
  return value.length <= 10 || Number.isNaN(date.getTime()) ? '—' : timeFormatter.format(date);
};
const unique = (values: string[]) => [...new Set(values)].sort((a, b) => a.localeCompare(b, 'es'));

const emptyCalls: Llamada[] = [];

export function EmergencyDashboardPage({ session }: { session: Sesion }) {
  const { md: wideEnoughForFixedActions } = Grid.useBreakpoint();
  const today = useLimaToday();
  const { key: entryKey, state: locationState } = useLocation();
  const overviewFilters = useMemo(
    () => pendingOverviewFilters(locationState, today.anio, today.mes),
    [locationState, today.anio, today.mes],
  );
  const [mantenimientosPreventivos] = useState<MantenimientoPreventivo[]>([]);
  const [filters, setFilters, restored] = useViewState<FiltrosSeleccionLlamadas>(
    'filters',
    () => ({ ...initialFilters(), anio: [today.anio], mes: [today.mes] }),
  );
  const initializedScope = useRef<string | null>(null);
  const scrolledEntry = useRef<string | null>(null);
  const [appliedEntry, setAppliedEntry] = useState<string | null>(null);
  const awaitingOverviewFilters = !!overviewFilters && appliedEntry !== entryKey;
  useEffect(() => {
    if (!overviewFilters || appliedEntry === entryKey) return;
    initializedScope.current = null;
    setFilters({ ...initialFilters(), ...overviewFilters });
    setAppliedEntry(entryKey);
  }, [overviewFilters, appliedEntry, entryKey, setFilters]);
  const [tableDate, setTableDate] = useState<Dayjs | null>(null);
  const periodKey = `${filters.anio.join(',')}|${filters.mes.join(',')}`;
  useEffect(() => {
    setTableDate((date) =>
      date &&
      (!matchesSelection(filters.anio, date.year()) ||
        !matchesSelection(filters.mes, date.month() + 1))
        ? null
        : date,
    );
  }, [periodKey]);
  const [contextHidden, setContextHidden] = useViewState('contextHidden', false);
  const [attempt, setAttempt] = useState(0);
  const pageParams = new URLSearchParams();
  const requestedClientId = session.rol === 'Cliente' ? session.idCliente : filters.idCliente;
  if (requestedClientId) pageParams.set('cliente_id', requestedClientId);
  for (const year of filters.anio.length ? filters.anio : [today.anio]) pageParams.append('anios', String(year));
  for (const month of filters.mes.length ? filters.mes : [today.mes]) pageParams.append('meses', String(month));
  const dashboard = useRemoteResource(
    portalRepository.cargarPanelEmergencias, pageParams.toString(), attempt, !awaitingOverviewFilters,
  );
  const metadata = dashboard.data?.filtros ?? null;
  const clientId = String(dashboard.data?.cliente_id ?? '');
  const metricParams = new URLSearchParams(pageParams);
  if (filters.busqueda.trim()) metricParams.set('q', filters.busqueda.trim().slice(0, 500));
  for (const [key, values] of Object.entries({
    dias: filters.dia, local_ids: filters.locacion,
    maquina_ids: filters.idMaquina, estados: filters.estadoOperativo, tipo: filters.tipo,
    grupo: filters.grupo, subgrupo: filters.subgrupo, elemento_utilizado: filters.elementoUtilizado,
  })) {
    for (const value of values) metricParams.append(key, String(value));
  }
  const hasMetricFilters = metricParams.toString() !== pageParams.toString();
  if (clientId) metricParams.set('cliente_id', clientId);
  const filteredMetrics = useRemoteResource(
    portalRepository.resumirEmergencias, metricParams.toString(), attempt, !!clientId && hasMetricFilters,
  );
  const metrics = hasMetricFilters ? filteredMetrics.data : dashboard.data?.metricas;
  const records = dashboard.data?.llamadas ?? emptyCalls;
  const maquinas = useMemo(() => machinesFromFilters(metadata), [metadata]);
  const loading = awaitingOverviewFilters || dashboard.loading;
  const { error } = dashboard;
  const retry = () => setAttempt((value) => value + 1);
  usePageLoading(loading);
  const { setResumenEsBcp } = useOutletContext<{ setResumenEsBcp: (value: boolean) => void }>();
  useEffect(() => {
    if (!metadata) return;
    setResumenEsBcp(metadata.clientes.some((client) => String(client.id) === clientId && client.numero_documento === '20100047218'));
  }, [metadata, clientId, setResumenEsBcp]);
  const [selectedEquipment, setSelectedEquipment] = useState<Maquina | null>(null);
  const [certificate, setCertificate] = useState<Llamada | null>(null);
  const [selectedCallId, setSelectedCallId] = useState<string | null>(null);
  const filterScope = clientId;
  useEffect(() => {
    if (!metadata) return;
    const first = initializedScope.current === null;
    const changedScope = initializedScope.current !== filterScope;
    initializedScope.current = filterScope;
    if (changedScope && !(first && (restored || overviewFilters))) {
      setFilters((current) => ({ ...current, locacion: metadata.seleccion_inicial.locaciones.map(String), idMaquina: metadata.seleccion_inicial.maquinas, estadoOperativo: metadata.seleccion_inicial.estados, anio: metadata.seleccion_inicial.anios, mes: metadata.seleccion_inicial.meses, dia: [] }));
      return;
    }
    const valid = new Set(metadata.locaciones.map((local) => String(local.id_local)));
    const validYears = new Set([...(metadata.anios ?? []), ...(overviewFilters?.anio ?? [])]);
    setFilters((current) => ({
      ...current,
      locacion: current.locacion.filter((id) => valid.has(id)),
      anio: current.anio.some((year) => validYears.has(year)) ? current.anio.filter((year) => validYears.has(year)) : [today.anio],
      mes: current.mes.some((month) => metadata.meses.includes(month)) ? current.mes.filter((month) => metadata.meses.includes(month)) : [today.mes],
      idMaquina: current.idMaquina.filter((id) => metadata.maquinas.some((machine) => machine.id === id)),
      estadoOperativo: current.estadoOperativo.filter((status) => metadata.estados.includes(status) ||
        (status === 'Pendiente' && !!overviewFilters)),
    }));
  }, [metadata, filterScope, overviewFilters]);
  useEffect(() => {
    if (loading || !metadata || !overviewFilters || scrolledEntry.current === entryKey) return;
    scrolledEntry.current = entryKey;
    document.getElementById('detalle-llamadas')?.scrollIntoView({ behavior: 'smooth' });
  }, [loading, metadata, overviewFilters, entryKey]);
  const scopedRecords = useMemo(
    () =>
      records.filter(
        (item) => session.rol === 'Administrador' || item.idCliente === session.idCliente,
      ),
    [records, session],
  );
  const scopedEquipment = useMemo(
    () =>
      maquinas.filter(
        (item) => session.rol === 'Administrador' || item.idCliente === session.idCliente,
      ),
    [maquinas, session],
  );
  const rows = useMemo(() => filterEmergencies(scopedRecords, filters), [scopedRecords, filters]);
  // La fila seleccionada solo resalta categorías; no cambia filtros ni totales.
  const selectedCall = rows.find((row) => row.id === selectedCallId);
  const monthRows = useMemo(
    () => filterEmergencies(scopedRecords, filters, { ignoreDay: true }),
    [scopedRecords, filters],
  );
  const comparisonRows = useMemo(
    () => filterEmergencies(scopedRecords, filters, { ignorePeriod: true }),
    [scopedRecords, filters],
  );
  const years = unique((metadata?.anios ?? []).map(String))
    .map(Number)
    .sort((a, b) => b - a);
  const selectedYears = filters.anio.length ? filters.anio : years;
  const selectedMonths = filters.mes.length ? filters.mes : months.map((_, index) => index + 1);
  const comparisonYears = useMemo(() => {
    const selection = filters.anio.length ? filters.anio : years;
    return [
      ...new Set(selection.length === 1 ? [selection[0]!, selection[0]! - 1] : selection),
    ].sort((a, b) => b - a);
  }, [filters.anio, years.join(',')]);
  const singlePeriod = selectedYears.length === 1 && selectedMonths.length === 1;
  const annual = filters.anio.length === 0;
  const monthly = !annual && filters.mes.length === 0;
  const annualData = useMemo(() => yearlyCounts(rows), [rows]);
  const monthlyTotals = useMemo(
    () =>
      monthlySeries(rows, selectedYears).map((point, index) => ({
        day: index + 1,
        count: selectedYears.reduce((sum, year) => sum + (point[year] ?? 0), 0),
      })),
    [rows, selectedYears.join(',')],
  );
  const dailyData = useMemo(() => {
    const calendar = dailyCounts(metrics ? [] : monthRows, selectedYears, selectedMonths);
    if (!metrics) return calendar;
    const counts = new Map(metrics.daily.map(({ day, count }) => [day, count]));
    return calendar.map(({ day }) => ({ day, count: counts.get(day) ?? 0 }));
  }, [monthRows, metrics, filters.anio, filters.mes, years.join(',')]);
  const monthlyData = useMemo(
    () => monthlySeries(comparisonRows, comparisonYears, filters.mes, filters.dia),
    [comparisonRows, comparisonYears, filters.mes, filters.dia],
  );
  const kpis = metrics?.totals ?? emergencyKpis(rows);
  const recurringMachines = concurrentMachines(rows);
  const leadingMachine = recurringMachines[0];
  const equipmentById = useMemo(() => new Map(scopedEquipment.map((machine) => [machine.id, machine])), [scopedEquipment]);
  const machineCode = (id: string) => equipmentById.get(id)?.codigo.trim() || id;
  const leadingLocation = rows.find((row) => row.idMaquina === leadingMachine?.name)?.locacion;
  const locations = metadata?.locaciones.map((local) => ({ value: String(local.id_local), label: local.nombre })) ?? [];
  const machines = (metadata?.maquinas ?? []).filter((machine) => !filters.locacion.length || filters.locacion.includes(String(machine.id_local)));
  const categoryBase = filterEmergencies(
    scopedRecords,
    { ...filters, dia: [], tipo: [], grupo: [], subgrupo: [], elementoUtilizado: [], busqueda: '' },
    { ignorePeriod: true },
  );
  const types = unique(categoryBase.map((item) => item.tipo));
  const groups = unique(
    categoryBase
      .filter((item) => matchesSelection(filters.tipo, item.tipo))
      .map((item) => item.grupo),
  );
  const subgroups = unique(
    categoryBase
      .filter(
        (item) =>
          matchesSelection(filters.tipo, item.tipo) && matchesSelection(filters.grupo, item.grupo),
      )
      .map((item) => item.subgrupo),
  );
  const elements = unique(
    categoryBase
      .filter(
        (item) =>
          matchesSelection(filters.tipo, item.tipo) &&
          matchesSelection(filters.grupo, item.grupo) &&
          matchesSelection(filters.subgrupo, item.subgrupo),
      )
      .map((item) => item.elementoUtilizado),
  );
  function toggleCategory(key: 'tipo' | 'grupo' | 'subgrupo' | 'elementoUtilizado', name: string) {
    const selected = filters[key];
    changeFilter(
      key,
      selected.includes(name) ? selected.filter((value) => value !== name) : [...selected, name],
    );
  }
  function categoryData(key: 'tipo' | 'grupo' | 'subgrupo' | 'elementoUtilizado') {
    const counts = metrics?.[key === 'elementoUtilizado' ? 'elemento_utilizado' : key];
    const categories = counts ?? countBy(filterEmergencies(scopedRecords, { ...filters, [key]: [] }), key);
    const ranked = categories
      .filter(({ name, value }) => name.trim() && Number.isSafeInteger(value) && value > 0)
      .sort((a, b) => b.value - a.value || a.name.localeCompare(b.name, 'es'));
    if (key !== 'tipo') return ranked.slice(0, 5);
    const codes = new Set<string>(codigosReclamoFinal);
    return ranked.filter((item) => codes.has(item.name));
  }
  function changeFilter<K extends keyof FiltrosSeleccionLlamadas>(
    key: K,
    value: FiltrosSeleccionLlamadas[K],
  ) {
    setSelectedCallId(null);
    setFilters((current) => {
      const next = { ...current, [key]: value };
      if (key === 'anio' && !next.anio.length) next.anio = [today.anio];
      if (key === 'mes' && !next.mes.length) next.mes = [today.mes];
      if (key === 'anio' || key === 'mes') {
        const yearSelection = next.anio.length ? next.anio : years;
        const monthSelection = next.mes.length ? next.mes : months.map((_, index) => index + 1);
        const maxDay = Math.max(
          ...yearSelection.flatMap((year) =>
            monthSelection.map((month) => new Date(Date.UTC(year, month, 0)).getUTCDate()),
          ),
        );
        next.dia = next.dia.filter((day) => day <= maxDay);
      }
      if (key === 'idCliente') {
        next.anio = [today.anio];
        next.mes = [today.mes];
        next.dia = [];
        next.locacion = [];
        next.idMaquina = [];
        next.estadoOperativo = [];
        next.tipo = [];
        next.grupo = [];
        next.subgrupo = [];
        next.elementoUtilizado = [];
      }
      if (key === 'locacion') {
        next.idMaquina = [];
        next.tipo = [];
        next.grupo = [];
        next.subgrupo = [];
        next.elementoUtilizado = [];
      }
      if (key === 'tipo') {
        next.grupo = [];
        next.subgrupo = [];
        next.elementoUtilizado = [];
      }
      if (key === 'grupo') {
        next.subgrupo = [];
        next.elementoUtilizado = [];
      }
      if (key === 'subgrupo') next.elementoUtilizado = [];
      return next;
    });
  }
  function reset() {
    setSelectedCallId(null);
    setFilters({
      ...initialFilters(),
      anio: [today.anio],
      mes: [today.mes],
      locacion: metadata?.seleccion_inicial.locaciones.map(String) ?? [],
    });
  }
  function selectField(
    label: string,
    value: string[],
    values: string[],
    key: 'locacion' | 'estadoOperativo' | 'tipo' | 'grupo' | 'subgrupo' | 'elementoUtilizado',
  ) {
    return (
      <MultipleFilter
        label={label}
        value={value}
        className={`emergency-filter-${key}`}
        options={values.map((item) => ({
          value: item,
          label: item,
        }))}
        onChange={(next) => changeFilter(key, next)}
      />
    );
  }
  function toggleDay(day: number) {
    changeFilter(
      'dia',
      filters.dia.includes(day)
        ? filters.dia.filter((value) => value !== day)
        : [...filters.dia, day].sort((a, b) => a - b),
    );
  }
  function showCallsByStatus(status: 'Pendiente' | 'Parado') {
    changeFilter('estadoOperativo', [status]);
    document.getElementById('detalle-llamadas')?.scrollIntoView({ behavior: 'smooth' });
  }
  const periodLabel = `${filters.mes.length ? filters.mes.map((month) => months[month - 1]).join(', ') : 'Todos los meses'} · ${filters.anio.length ? filters.anio.join(', ') : 'Todos los años'}`;
  const activityLabel =
    singlePeriod && filters.dia.length === 1
      ? dateLabel(selectedYears[0]!, selectedMonths[0]!, filters.dia[0]!)
      : `${periodLabel}${filters.dia.length ? ` · Días ${filters.dia.join(', ')}` : ''}`;
  const selectedDayRecords = rows.length;
  const lastUpdate = records.reduce((latest, row) => (row.fecha > latest ? row.fecha : latest), '');
  const summary = `${rows.length} ${rows.length === 1 ? 'llamada' : 'llamadas'} · ${new Set(rows.map((row) => row.locacion)).size} ${new Set(rows.map((row) => row.locacion)).size === 1 ? 'locación' : 'locaciones'}`;
  const yearDataHasPrevious = comparisonRows.some(
    (item) => Number(item.fecha.slice(0, 4)) === selectedYears[0]! - 1,
  );
  const machineRanking = useMemo(() => {
    const callsByMachine = new Map<string, Llamada>();
    for (const row of rows) {
      if (!callsByMachine.has(row.idMaquina)) callsByMachine.set(row.idMaquina, row);
    }
    return countBy(rows, 'idMaquina').map(({ name: id, value }) => {
      const equipment = equipmentById.get(id);
      const call = callsByMachine.get(id);
      return {
        id,
        value,
        name: equipment?.codigo.trim() || call?.codigoMaquina?.trim() || id,
        locacion: equipment?.locacion.trim() || call?.locacion.trim() || '',
        ubicacion: equipment?.nombre.trim() || call?.ubicacionMaquina?.trim(),
      };
    });
  }, [rows, equipmentById]);
  if (error) return <Alert type="error" title="No se pudieron cargar los filtros." showIcon action={<Button onClick={retry}>Reintentar</Button>} />;
  return (
    <div className="emergency-dashboard">
      <section
        className={`emergency-context shared-filter-scope ${contextHidden ? 'is-collapsed' : ''}`}
        aria-label="Filtros de emergencia"
      >
        <header className="emergency-context-header">
          <h2>Período y equipos</h2>
          <Button
            type="text"
            className="emergency-context-toggle"
            aria-expanded={!contextHidden}
            aria-controls="emergency-context-content"
            icon={contextHidden ? <ChevronDown size={16} /> : <ChevronUp size={16} />}
            onClick={() => setContextHidden((current) => !current)}
          >
            {contextHidden ? 'Mostrar filtros' : 'Ocultar filtros'}
          </Button>
        </header>
        <div
          id="emergency-context-content"
          className="emergency-context-content"
          hidden={contextHidden}
        >
          <FilterGrid className="emergency-context-row" role="group" aria-label="Período y equipos">
            {session.rol === 'Administrador' && (
              <FilterField label="Cliente" className="emergency-filter emergency-filter-client">
                <FilterSelect
                  popupMatchSelectWidth={false}
                  classNames={{ popup: { root: 'emergency-filter-popup' } }}
                  aria-label="Cliente"
                  showSearch
                  optionFilterProp="label"
                  labelRender={({ label }) => label ?? 'Cliente no disponible'}
                  notFoundContent="No hay clientes activos que coincidan."
                  value={clientId}
                  onChange={(value) => changeFilter('idCliente', value)}
                  options={[
                    ...(metadata?.clientes.map((client) => ({ value: String(client.id), label: client.nombre })) ?? []),
                  ]}
                />
              </FilterField>
            )}
            <FilterField label="Año" className="emergency-filter emergency-filter-year">
              <PeriodPicker
                disabled={!metadata?.disponibilidad.periodos}
                picker="year"
                label="Años"
                placeholder="Todos los años"
                allowedYears={[...new Set([...(metadata?.anios ?? []), ...(overviewFilters?.anio ?? [])])]}
                value={filters.anio.map(String)}
                onChange={(values) => changeFilter('anio', values.map(Number))}
              />
            </FilterField>
            <FilterField label="Mes" className="emergency-filter emergency-filter-month">
              <PeriodPicker
                label="Meses"
                placeholder="Todos los meses"
                disabled={!metadata?.disponibilidad.periodos}
                monthOnly
                value={filters.mes.map((month) => `2000-${String(month).padStart(2, '0')}`)}
                onChange={(values) =>
                  changeFilter('mes', [
                    ...new Set(values.map((value) => Number(value.slice(5, 7)))),
                  ])
                }
              />
            </FilterField>
            <MultipleFilter label="Locación" value={filters.locacion} options={locations} onChange={(value) => changeFilter('locacion', value)} />
            <MultipleFilter
              disabled={!metadata?.disponibilidad.maquinas}
              label="Máquina"
              className="emergency-filter-machine"
              value={filters.idMaquina}
              options={machines.map((machine) => ({
                value: machine.id,
                label: `${machine.codigo} · ${machine.nombre}`,
              }))}
              onChange={(value) => changeFilter('idMaquina', value)}
            />
            <StatusFilter
              disabled={!metadata || (!metadata.disponibilidad.estados && !overviewFilters)}
              label="Estado de llamada"
              value={filters.estadoOperativo}
              options={overviewFilters && metadata
                ? [...new Set([...metadata.estados, 'Pendiente'])]
                : metadata?.estados ?? []}
              onChange={(value) => changeFilter('estadoOperativo', value)}
              className="emergency-filter emergency-filter-estadoOperativo"
            />
            <Button
              className="emergency-reset"
              aria-label="Restablecer filtros"
              title="Restablecer filtros"
              type="link"
              size="large"
              icon={<RotateCcw size={12} />}
              onClick={reset}
            >
              <span className="emergency-reset-label">Restablecer filtros</span>
            </Button>
          </FilterGrid>
          <FilterGrid
            className="emergency-category-filters"
            role="group"
            aria-label="Clasificación de llamadas"
          >
            <span>Clasificación</span>
            {selectField('Tipo de reclamo', filters.tipo, types, 'tipo')}
            {selectField('Grupo', filters.grupo, groups, 'grupo')}
            {selectField('Subgrupo', filters.subgrupo, subgroups, 'subgrupo')}
            {selectField('Elementos', filters.elementoUtilizado, elements, 'elementoUtilizado')}
          </FilterGrid>
        </div>
      </section>
      {loading ? (
        <div className="emergency-loading" role="status">
          <Spin />
          <span>Cargando operaciones de emergencia…</span>
        </div>
      ) : (
        <>
          <div className="emergency-activity-label" aria-live="polite">
            <span>Actividad de {activityLabel}</span>
            <span>{summary}</span>
          </div>
          <section className="emergency-top-grid">
            <div className="emergency-kpis" aria-label="Indicadores de emergencia">
              {[
                {
                  label: 'Llamadas recibidas',
                  value: kpis.received,
                },
                {
                  label: 'Atendidas',
                  value: kpis.attended,
                  detail: `${kpis.open} llamadas pendientes`,
                  detailAlert: kpis.open > 0,
                },
                {
                  label: 'Máquina concurrente',
                  value: leadingMachine ? machineCode(leadingMachine.name) : '—',
                  detail: leadingMachine
                    ? `${leadingLocation} · ${leadingMachine.value} llamadas`
                    : 'Sin llamadas repetidas',
                  recurring: true,
                },
                {
                  label: 'Equipos con llamadas en estado «Parado»',
                  value: kpis.inoperative,
                  detail: 'Ver llamadas en estado «Parado» del período',
                  status: 'Parado',
                },
              ].map((kpi) => (
                <article
                  className={`emergency-kpi ${kpi.status ? 'emergency-kpi-alert' : ''}`}
                  key={kpi.label}
                >
                  <span>{kpi.label}</span>
                  <strong>{kpi.value}</strong>
                  {kpi.label === 'Atendidas' ? (
                    <button type="button" className="emergency-kpi-pending" onClick={() => showCallsByStatus('Pendiente')}>
                      {kpi.detail}
                    </button>
                  ) : kpi.status === 'Parado' ? (
                    <button type="button" className="emergency-kpi-pending" onClick={() => showCallsByStatus('Parado')}>
                      {kpi.detail}
                    </button>
                  ) : kpi.detail && (
                    <small className={kpi.detailAlert ? 'emergency-kpi-open' : undefined}>
                      {kpi.detail}
                    </small>
                  )}
                  {kpi.recurring && leadingMachine && leadingMachine.value > 3 && (
                    <Popover
                      title="Top de máquinas concurrentes"
                      trigger="click"
                      placement="bottomLeft"
                      content={
                        <ol className="emergency-concurrency-top">
                          {recurringMachines.map((machine) => (
                            <li key={machine.name}>
                              <span>
                                <b>{machineCode(machine.name)}</b>
                                <small>
                                  {rows.find((row) => row.idMaquina === machine.name)?.locacion}
                                </small>
                              </span>
                              <strong>{machine.value} llamadas</strong>
                            </li>
                          ))}
                        </ol>
                      }
                    >
                      <Button
                        type="text"
                        className="emergency-concurrency-trigger"
                        icon={<ChevronDown size={14} />}
                      >
                        Ver top
                      </Button>
                    </Popover>
                  )}
                </article>
              ))}
            </div>
            <ChartCard
              title={
                annual ? 'Llamadas por año' : monthly ? 'Llamadas por mes' : 'Llamadas por día'
              }
              subtitle={
                annual
                  ? `Totales anuales · ${periodLabel}`
                  : monthly
                    ? `Los doce meses · ${filters.anio.join(', ')}`
                    : 'Días de los meses y años seleccionados'
              }
              extra={
                <span className="emergency-chart-total">
                  TOTAL PERÍODO <b>{annual || monthly ? rows.length : monthRows.length}</b>
                </span>
              }
            >
              <DailyCallsChart
                data={annual ? annualData : monthly ? monthlyTotals : dailyData}
                annual={annual}
                monthly={monthly}
                selectedDays={filters.dia}
                onSelectDay={toggleDay}
              />
              <p className="emergency-chart-note">
                {annual
                  ? `Llamadas agrupadas por año${filters.dia.length ? ` · Días ${filters.dia.join(', ')}` : ''}`
                  : monthly
                    ? `Llamadas agrupadas por mes${filters.dia.length ? ` · Días ${filters.dia.join(', ')}` : ''}`
                    : filters.dia.length === 0
                      ? 'Todos los días del período'
                      : `Días seleccionados: ${filters.dia.join(', ')} · ${selectedDayRecords} ${selectedDayRecords === 1 ? 'llamada' : 'llamadas'}`}
              </p>
            </ChartCard>
          </section>
          <section className="emergency-chart-grid">
            <MachineCallsChart data={machineRanking} totalCalls={rows.length} />
            {/* Oculto por solicitud: conservar la comparación mensual para poder reactivarla. */}
            {false && (
              <ChartCard
                className="chart-period-independent"
                title="Llamadas por años y meses"
                subtitle="Comparación mensual · mismo contexto y filtros"
              >
                <MonthlyCallsChart data={monthlyData} years={comparisonYears} />
                {comparisonYears.length === 2 &&
                  selectedYears.length === 1 &&
                  !yearDataHasPrevious && (
                    <p className="emergency-chart-note">Sin registros para el año anterior.</p>
                  )}
              </ChartCard>
            )}
            <ChartCard
              title="Tipo de reclamo"
              subtitle={`${filters.dia.length === 0 ? 'Todos los días' : `Días ${filters.dia.join(', ')}`} · ${rows.length} llamadas`}
            >
              <CategoryDonutChart
                data={categoryData('tipo')}
                selectedNames={selectedCall ? [selectedCall.tipo] : filters.tipo}
                onSelect={(name) => toggleCategory('tipo', name)}
              />
            </ChartCard>
            <ChartCard
              title="Grupos"
              subtitle="Cantidad de llamadas según área de la maquina reportada."
            >
              <RankingBarChart
                data={categoryData('grupo')}
                selectedNames={selectedCall ? [selectedCall.grupo] : filters.grupo}
                onSelect={(name) => toggleCategory('grupo', name)}
              />
            </ChartCard>
            <ChartCard
              title="Subgrupos"
              subtitle="Detalle del área reportada, como puerta o nivelación."
            >
              <RankingBarChart
                data={categoryData('subgrupo')}
                color={chartTokens.purple}
                selectedNames={selectedCall ? [selectedCall.subgrupo] : filters.subgrupo}
                onSelect={(name) => toggleCategory('subgrupo', name)}
              />
            </ChartCard>
            <ChartCard
              title="Elementos utilizados"
              subtitle="Elementos registrados en las llamadas"
            >
              <RankingBarChart
                data={categoryData('elementoUtilizado')}
                selectedNames={
                  selectedCall ? [selectedCall.elementoUtilizado] : filters.elementoUtilizado
                }
                onSelect={(name) => toggleCategory('elementoUtilizado', name)}
                color={chartTokens.orange}
              />
            </ChartCard>
          </section>
          <section className="emergency-detail-panel compact-detail-panel">
            <header className="emergency-detail-header">
              <div className="emergency-detail-heading">
                <h2 id="detalle-llamadas">Detalle de llamadas de emergencia</h2>
                <p>
                  {activityLabel} · {summary}
                </p>
              </div>
              <div className="emergency-detail-actions">
                <div className="emergency-detail-search shared-filter-scope">
                  <FilterInput
                    aria-label="Buscar ticket o detalle de reclamo y observación"
                    placeholder="Buscar ticket, reclamo…"
                    maxLength={500}
                    prefix={<Search size={14} />}
                    allowClear
                    value={filters.busqueda}
                    onChange={(event) => changeFilter('busqueda', event.target.value)}
                  />
                </div>
                <span className="emergency-last-update">
                  Último registro: {lastUpdate ? formatDate(lastUpdate) : '—'}
                </span>
                <ExportButton
                  disabled={!rows.length || rows.some((row) => !row.permiteExportar)}
                  onExcel={() => void downloadSelection('emergencias', rows.map((row) => row.id), 'xlsx', 'llamadas-emergencia').catch(reportDownloadError)}
                  onPdf={() => void downloadSelection('emergencias', rows.map((row) => row.id), 'pdf', 'llamadas-emergencia').catch(reportDownloadError)}
                />
              </div>
            </header>
            <DataTable<Llamada>
              initialPageSize={12}
              rows={rows.filter(
                (row) => !tableDate || row.fecha.slice(0, 10) === tableDate.format('YYYY-MM-DD'),
              )}
              selectedRowId={selectedCall?.id ?? null}
              onRowSelect={(row) =>
                setSelectedCallId((current) => (current === row.id ? null : row.id))
              }
              getRowId={(row) => row.id}
              emptyTitle={
                scopedRecords.length
                  ? 'Sin llamadas para esta selección'
                  : 'Sin emergencias registradas'
              }
              onResetFilters={
                scopedRecords.length
                  ? () => {
                      setTableDate(null);
                      setFilters({
                        ...initialFilters(),
                        anio: [today.anio],
                        mes: [today.mes],
                        dia: [],
                      });
                    }
                  : undefined
              }
              emptyMessage={
                scopedRecords.length
                  ? 'Prueba otro día, período o selección de equipos.'
                  : 'Las atenciones aparecerán aquí cuando se registren.'
              }
              columns={[
                {
                  key: 'fecha',
                  label: 'Fecha',
                  filterActive: !!tableDate,
                  filterDropdown: (
                    <div
                      className="data-table-filter-dropdown"
                      onKeyDown={(event) => event.stopPropagation()}
                    >
                      <DatePicker
                        aria-label="Fecha"
                        value={tableDate}
                        onChange={setTableDate}
                        disabledDate={(date) =>
                          !matchesSelection(filters.anio, date.year()) ||
                          !matchesSelection(filters.mes, date.month() + 1)
                        }
                        defaultPickerValue={
                          filters.anio.length && filters.mes.length
                            ? dayjs(
                                `${filters.anio[0]}-${String(filters.mes[0]).padStart(2, '0')}-01`,
                              )
                            : undefined
                        }
                      />
                    </div>
                  ),
                  render: (row) => (
                    <span className="emergency-table-date">
                      <span>{formatDate(row.fecha)}</span>
                      <small>{timeLabel(row.fecha)}</small>
                    </span>
                  ),
                },
                { key: 'ticket', label: 'Ticket', render: (row) => row.ticket ?? '—' },
                {
                  key: 'machineLocation',
                  label: (
                    <span className="emergency-machine-heading">
                      <span>MÁQUINA</span>
                      <span>UBICACIÓN</span>
                      <small>LOCACIÓN</small>
                    </span>
                  ),
                  sortValue: (row) =>
                    `${row.codigoMaquina ?? row.idMaquina} ${row.ubicacionMaquina ?? ''} ${row.locacion}`,
                  render: (row) => {
                    const machine = scopedEquipment.find((item) => item.id === row.idMaquina);
                    const code = row.codigoMaquina ?? machine?.codigo ?? row.idMaquina;
                    return (
                      <span className="emergency-machine-cell">
                        {machine ? (
                          <Button
                            className="emergency-machine-link compact-machine-link"
                            type="link"
                            aria-label={`Ver ficha de la máquina ${code}`}
                            onClick={() => setSelectedEquipment(machine)}
                          >
                            {code}
                          </Button>
                        ) : <strong>{code}</strong>}
                        <small>{row.ubicacionMaquina ?? '—'}</small>
                        <small>{row.locacion}</small>
                      </span>
                    );
                  },
                },
                {
                  key: 'estadoOperativo',
                  label: 'Estado de llamada',
                  render: (row) => <StatusBadge status={emergencyStatus(row)} />,
                },
                {
                  key: 'observacion',
                  label: 'Observación técnica',
                  filterable: true,
                  filterPlaceholder: 'Buscar observación técnica',
                  render: (row) => (
                    <ExpandableText className="emergency-observation">
                      {row.observacion}
                    </ExpandableText>
                  ),
                },
                {
                  key: 'mecanicoEmergencia',
                  // Corresponde al mecánico de emergencia de la llamada.
                  label: 'Mecánico',
                  render: (row) => {
                    const parts = row.mecanicoEmergencia?.trim().split(/\s+/) ?? [];
                    const split = Math.ceil(parts.length / 2);
                    return (
                      <span className="emergency-mechanic-cell">
                        <span>{parts.slice(0, split).join(' ') || 'Sin registrar'}</span>
                        {parts.length > 1 && <span>{parts.slice(split).join(' ')}</span>}
                      </span>
                    );
                  },
                },
                {
                  key: 'tipoReclamoFinal',
                  // Corresponde al tipo de reclamo final; el título visible se abrevia.
                  label: 'Tipo de reclamo',
                  filterable: true,
                  filterText: (row) => row.tipoReclamoFinal ?? '',
                  filterOptions: [
                    ...codigosReclamoFinal.map((codigo) => ({ text: codigo, value: codigo })),
                    { text: 'Sin registrar', value: '' },
                  ],
                  render: (row) => (
                    <span className="emergency-complaint-cell">
                      <strong>{row.tipoReclamoFinal || 'Sin registrar'}</strong>
                      <ExpandableText className="emergency-observation">
                        {row.reclamo || 'Sin registrar'}
                      </ExpandableText>
                    </span>
                  ),
                },
                {
                  key: 'actions',
                  label: 'Acciones',
                  width: 120,
                  fixed: wideEnoughForFixedActions ? 'right' : undefined,
                  render: (row) => row.ticket ? (
                    <CertificateAction
                      reference={row.ticket}
                      onClick={() => setCertificate(row)}
                    />
                  ) : null,
                },
              ]}
            />
          </section>
        </>
      )}
      <ServiceCertificateDialog
        dataset="emergencias"
        taskNumber={certificate?.ticket ?? undefined}
        onClose={() => setCertificate(null)}
      />
      <EquipmentHistoryDialog
        maquinas={selectedEquipment}
        llamadas={scopedRecords}
        mantenimientosPreventivos={mantenimientosPreventivos.filter(
          (item) => session.rol === 'Administrador' || item.idCliente === session.idCliente,
        )}
        onClose={() => setSelectedEquipment(null)}
      />
    </div>
  );
}
