import { machinesFromFilters } from '../../api/dashboardContracts';
import { StatusFilter } from '../../components/filters/statusFilter';
import {
  FilterField,
  FilterSelect,
  FilterGrid,
} from '../../components/filters/filterControls';
import { EmptyState } from '../../components/feedback/emptyState';
import { useEffect, useRef, useState } from 'react';
import { useLocation, useOutletContext } from 'react-router-dom';
import { usePageLoading } from '../../hooks/usePageLoading';
import { Alert, Button, DatePicker } from 'antd';
import type { Dayjs } from 'dayjs';
import type {
  Maquina,
  Llamada,
  MantenimientoPreventivo,
  Sesion,
} from '../../types/modelosDominio';
import { useFilterMetadata } from '../../hooks/useFilterMetadata';
import { useDashboardFilters } from '../../hooks/useDashboardFilters';
import { DataTable } from '../../components/data/dataTable';
import { useViewState } from '../../hooks/useViewState';
import { ChartCard } from '../../components/charts/chartCard';
import { ChevronDown, ChevronUp, Download, RotateCcw } from 'lucide-react';
import { categoryColors } from '../../theme/chartTokens';
import { Pie, PieChart, ResponsiveContainer, Tooltip } from 'recharts';
import { getStatusToken } from '../../theme/statusTokens';
import { StatusBadge } from '../../components/feedback/statusBadge';
import { downloadSelection, reportDownloadError } from '../../api/portalDownloads';
import { machineStatus } from './utils/machineStatus';
import { EquipmentHistoryDialog } from './components/equipmentHistoryDialog';
import { formatDate } from '../../utils/dateUtils';
import '../operations/operations.css';
import './elevators.css';

export function ElevatorsPage({ session }: { session: Sesion }) {
  const { setResumenEsBcp } = useOutletContext<{ setResumenEsBcp: (value: boolean) => void }>();
  const locationState = useLocation().state as { estado?: string; idCliente?: string; locaciones?: string[] } | null;
  const { filters, setFilter, resetFilters, restored: filtersRestored } = useDashboardFilters();
  const [maintenanceDate, setMaintenanceDate] = useState<Dayjs | null>(null);
  const llamadas: Llamada[] = [];
  const mantenimientosPreventivos: MantenimientoPreventivo[] = [];
  const [selected, setSelected] = useState<Maquina | null>(null);
  const { metadata, loading, error, retry } = useFilterMetadata('maquina', session);
  const maquinas = machinesFromFilters(metadata);
  usePageLoading(loading);
  const [equipmentIds, setEquipmentIds, equipmentRestored] = useViewState<string[]>('equipmentIds', []);
  const defaultsApplied = useRef(false);
  const resetInventoryFilters = () => {
    resetFilters();
    setEquipmentIds([]);
    setMaintenanceDate(null);
  };
  const [filtersHidden, setFiltersHidden] = useViewState('filtersHidden', false);
  useEffect(() => {
    if (locationState?.estado === 'Parado') {
      resetFilters();
      setEquipmentIds([]);
      setMaintenanceDate(null);
      setFilter('idCliente', locationState.idCliente ?? '');
      setFilter('locacion', locationState.locaciones ?? []);
      setFilter('estado', [machineStatus('Parado')]);
    }
  }, [locationState]);
  useEffect(() => {
    if (!metadata) return;
    const firstResponse = !defaultsApplied.current;
    const applyFilterDefaults = firstResponse && !filtersRestored;
    const applyMachineDefaults = firstResponse && !equipmentRestored;
    defaultsApplied.current = true;
    const validLocations = new Set((metadata?.locaciones ?? []).map((local) => String(local.id_local)));
    const selectedLocations = Array.isArray(filters.locacion) ? filters.locacion : [];
    setFilter('locacion', (applyFilterDefaults ? metadata.seleccion_inicial.locaciones.map(String) : selectedLocations).filter((id) => validLocations.has(id)));
    const validMachines = new Set(metadata.maquinas.map((machine) => machine.id));
    setEquipmentIds(metadata.disponibilidad.maquinas ? (applyMachineDefaults ? metadata.seleccion_inicial.maquinas : equipmentIds).filter((id) => validMachines.has(id)) : []);
    const validStatuses = new Set(metadata.estados.map(machineStatus));
    setFilter('estado', (applyFilterDefaults ? metadata.seleccion_inicial.estados : Array.isArray(filters.estado) ? filters.estado : []).filter((status) => validStatuses.has(status)));
  }, [metadata]);
  useEffect(() => {
    if (session.rol === 'Administrador' && !filters.idCliente && metadata?.clientes.length) {
      setFilter('idCliente', String(metadata.clientes[0].id));
    }
  }, [metadata, filters.idCliente, session.rol, setFilter]);
  const scoped = maquinas.filter(
    (item) => session.rol !== 'Cliente' || item.idCliente === session.idCliente,
  );
  const matchesFilter = (selection: string | string[], value: string) =>
    !selection ||
    (Array.isArray(selection)
      ? selection.length === 0 || selection.includes(value)
      : selection === value);
  const rows = scoped.filter(
    (item) =>
      (!filters.idCliente || item.idCliente === filters.idCliente) &&
      matchesFilter(filters.locacion, String(metadata?.maquinas.find((machine) => machine.id === item.id)?.id_local ?? '')) &&
      matchesFilter(filters.estado, item.estado) &&
      matchesFilter(equipmentIds, item.id),
  );
  const statuses = [...new Set((metadata?.estados ?? []).map(machineStatus))];
  useEffect(() => {
    const client = metadata?.clientes.find((item) => String(item.id) === (session.rol === 'Cliente' ? session.idCliente : filters.idCliente));
    setResumenEsBcp(client?.numero_documento === '20100047218');
  }, [metadata, session, filters.idCliente, setResumenEsBcp]);
  if (error) return <div className="operations-page operations-preventive operations-machines"><Alert type="error" title="No se pudieron cargar los filtros del inventario." showIcon action={<Button onClick={retry}>Reintentar</Button>} /></div>;
  const distribution = statuses.map((status) => {
    const count = rows.filter((item) => item.estado === status).length;
    return {
      status,
      count,
      percentage: rows.length ? (count / rows.length) * 100 : 0,
      color: getStatusToken(status).color,
    };
  });
  const ranking = (key: 'locacion') => {
    const counts = new Map<string, number>();
    rows.forEach((row) => counts.set(row[key], (counts.get(row[key]) ?? 0) + 1));
    return [...counts].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'es'));
  };
  const renderEquipmentRanking = (items: [string, number][]) => {
    return rows.length ? (
      <div className="machines-status-distribution machines-location-distribution">
        <div className="machines-status-pie" role="img" aria-label={items.map(([name, count]) => `${name}: ${count} equipos`).join('. ')}>
          <ResponsiveContainer width="100%" height="100%" minWidth={0}>
            <PieChart accessibilityLayer>
              <Pie data={items.map(([name, count], index) => ({ name, count, fill: categoryColors[index % categoryColors.length] }))} dataKey="count" nameKey="name" outerRadius="85%" stroke="white" strokeWidth={2} isAnimationActive={false} />
              <Tooltip formatter={(value, name) => [`${value} equipos`, name]} />
            </PieChart>
          </ResponsiveContainer>
        </div>
        <ul className="machines-status-legend machines-location-legend" aria-label="Equipos por locación" tabIndex={items.length > 5 ? 0 : undefined}>
          {items.map(([name, count], index) => (
            <li key={name}>
              <span><i style={{ background: categoryColors[index % categoryColors.length] }} aria-hidden="true" />{name}</span>
              <strong><span>{count}</span><small>{Math.round((count / rows.length) * 100)}%</small></strong>
            </li>
          ))}
        </ul>
      </div>
    ) : (
      <EmptyState
        chart
        title="Sin equipos para distribuir"
        description="Ajusta los filtros del inventario."
      />
    );
  };
  return (
    <div className="operations-page operations-preventive operations-machines">
      {error && <Alert type="error" title="No se pudieron cargar los filtros del inventario." showIcon action={<Button onClick={retry}>Reintentar</Button>} />}
      {!loading && metadata && !metadata.contenido_disponible && <Alert type="info" showIcon title="Todavía no hay datos de máquinas disponibles para este inventario." />}
      <section
        className="operations-filters shared-filter-scope maintenance-filter-panel"
        aria-label="Filtros del inventario"
      >
        <header className="operations-filters-header maintenance-filter-header">
          <h2>Equipos y estado</h2>
          <Button
            type="text"
            aria-expanded={!filtersHidden}
            aria-controls="machine-filter-content"
            icon={
              filtersHidden ? (
                <ChevronDown size={14} aria-hidden="true" />
              ) : (
                <ChevronUp size={14} aria-hidden="true" />
              )
            }
            onClick={() => setFiltersHidden((hidden) => !hidden)}
          >
            {filtersHidden ? 'Mostrar filtros' : 'Ocultar filtros'}
          </Button>
        </header>
        <div
          className="operations-filter-content"
          id="machine-filter-content"
          hidden={filtersHidden}
        >
          <FilterGrid className="maintenance-filter-row">
            {session.rol === 'Administrador' && (
              <FilterField
                label="Cliente"
                className="operations-filter-field maintenance-filter-field"
              >
                <FilterSelect
                  aria-label="Cliente"
                  showSearch
                  optionFilterProp="label"
                  labelRender={({ label }) => label ?? 'Cliente no disponible'}
                  notFoundContent="No hay clientes activos que coincidan."
                  value={filters.idCliente}
                  onChange={(value) => {
                    setFilter('idCliente', value);
                    setEquipmentIds([]);
                                  }}
                  options={[
                    ...(metadata?.clientes ?? []).map((client) => ({ value: String(client.id), label: client.nombre })),
                  ]}
                />
              </FilterField>
            )}
            <FilterField label="Locación" className="operations-filter-field maintenance-filter-field"><FilterSelect aria-label="Locación" mode="multiple" value={Array.isArray(filters.locacion) ? filters.locacion : []} onChange={(values: string[]) => { setFilter('locacion', values); setEquipmentIds([]); }} placeholder="Todas las locaciones" disabled={loading || !metadata} options={(metadata?.locaciones ?? []).filter((local) => !filters.idCliente || String(local.id_cliente) === String(metadata?.clientes.find((client) => String(client.id) === filters.idCliente)?.id_cliente)).map((local) => ({ value: String(local.id_local), label: local.nombre }))} /></FilterField>
            <StatusFilter
              value={filters.estado}
              options={statuses}
              onChange={(value) => setFilter('estado', value)}
              disabled={loading || !metadata?.disponibilidad.estados}
              className="operations-filter-field maintenance-filter-field"
            />
            <FilterField label="Máquina" className="operations-filter-field maintenance-filter-field">
              <FilterSelect aria-label="Máquina" mode="multiple" showSearch value={equipmentIds} onChange={setEquipmentIds} placeholder="Todas las máquinas" optionFilterProp="label" disabled={loading || !metadata?.disponibilidad.maquinas} options={(metadata?.maquinas ?? []).filter((machine) => (!filters.idCliente || metadata?.locaciones.some((local) => local.id_local === machine.id_local && local.id_cliente === metadata.clientes.find((client) => String(client.id) === filters.idCliente)?.id_cliente)) && (!Array.isArray(filters.locacion) || !filters.locacion.length || filters.locacion.includes(String(machine.id_local)))).map((machine) => ({ value: machine.id, label: `${machine.codigo} · ${machine.nombre}` }))} />
            </FilterField>
            <Button
              type="link"
              className="operations-reset maintenance-filter-reset"
              icon={<RotateCcw size={12} aria-hidden="true" />}
              onClick={resetInventoryFilters}
            >
              Restablecer filtros
            </Button>
          </FilterGrid>
        </div>
      </section>
      <section className="operations-summary" aria-label="Resumen del inventario">
        <div className="operations-distribution machines-state-panel chart-period-independent">
          <h2>Distribución por estado</h2>
          <div className="machines-total">
            <span>Total de equipos</span>
            <strong>{rows.length}</strong>
            <small>Equipos en la selección actual</small>
          </div>
          {rows.length ? (
            <div className="machines-status-distribution machines-location-distribution">
              <div
                className="machines-status-pie"
                role="img"
                aria-label={distribution
                  .map(({ status, count, percentage }) => `${status}: ${count} (${Math.round(percentage)}%)`)
                  .join('. ')}
              >
                <ResponsiveContainer width="100%" height="100%" minWidth={0}>
                  <PieChart accessibilityLayer>
                    <Pie
                      data={distribution.filter((item) => item.count > 0).map((item) => ({ ...item, fill: item.color }))}
                      dataKey="count"
                      nameKey="status"
                      outerRadius="85%"
                      stroke="white"
                      strokeWidth={2}
                      isAnimationActive={false}
                    />
                    <Tooltip formatter={(value, name) => [`${value} equipos`, name]} />
                  </PieChart>
                </ResponsiveContainer>
              </div>
              <ul className="machines-status-legend" aria-label="Equipos por estado">
                {distribution.map(({ status, count, percentage, color }) => (
                  <li key={status}>
                    <span><i style={{ background: color }} aria-hidden="true" />{status}</span>
                    <strong><span>{count}</span><small>{Math.round(percentage)}%</small></strong>
                  </li>
                ))}
              </ul>
            </div>
          ) : (
            <EmptyState compact title="Sin equipos para mostrar" description="No hay máquinas en la selección actual." />
          )}
        </div>
        <ChartCard
          className="chart-period-independent"
              title="Equipos por locación"
          subtitle="Distribución del inventario filtrado"
          expandedContent={renderEquipmentRanking(ranking('locacion'))}
        >
          {renderEquipmentRanking(ranking('locacion'))}
        </ChartCard>
      </section>
      <section className="operations-table compact-detail-panel">
        <div className="operations-table-heading">
          <h2>Equipos registrados</h2>
          <Button
            icon={<Download size={14} aria-hidden="true" />}
            disabled={!rows.length}
            onClick={() => void downloadSelection('maquinas', rows.map((row) => row.id), 'csv', 'inventario-ascensores').catch(reportDownloadError)}
          >
            Descargar inventario
          </Button>
        </div>
        <p className="machines-table-note">
          Selecciona el código de un equipo para consultar su ficha e historial de atención.
        </p>
        {loading ? (
          <p role="status">Cargando inventario…</p>
        ) : (
          <DataTable
            initialPageSize={12}
            rows={rows.filter((row) => !maintenanceDate || row.ultimoMantenimiento.slice(0, 10) === maintenanceDate.format('YYYY-MM-DD'))}
            getRowId={(row) => row.id}
            emptyTitle={scoped.length ? 'Sin coincidencias' : 'Sin máquinas registradas'}
            onResetFilters={scoped.length ? resetInventoryFilters : undefined}
            emptyMessage={
              scoped.length
                ? 'Ajusta la búsqueda, locación o estado de los equipos.'
                : 'Las máquinas aparecerán aquí cuando se registren.'
            }
            columns={[
              {
                key: 'codigo',
                label: 'Código del equipo',
                render: (row) => (
                  <Button
                    type="link"
                    className="compact-machine-link"
                    onClick={() => setSelected(row)}
                  >
                    {row.codigo}
                  </Button>
                ),
              },
              { key: 'nombre', label: 'Ubicación' },
              {
                key: 'marca',
                label: 'Marca',
                filterable: true,
                filterText: (row) => row.marca?.trim() || 'No definido',
                render: (row) => row.marca?.trim() || 'No definido',
              },
              { key: 'modelo', label: 'Modelo', filterable: true },
              { key: 'locacion', label: 'Locación', filterable: true },
              {
                key: 'ultimoMantenimiento',
                filterActive: !!maintenanceDate,
                filterDropdown: <div className="data-table-filter-dropdown" onKeyDown={(event) => event.stopPropagation()}><DatePicker aria-label="Último mantenimiento" value={maintenanceDate} onChange={setMaintenanceDate} /></div>,
                label: 'Último mantenimiento',
                render: (row) => formatDate(row.ultimoMantenimiento),
              },
              {
                key: 'estado',
                label: 'Estado',
                render: (row) => <StatusBadge status={row.estado} />,
              },
            ]}
          />
        )}
      </section>
      <EquipmentHistoryDialog
        maquinas={selected}
        llamadas={llamadas.filter(
          (item) => session.rol !== 'Cliente' || item.idCliente === session.idCliente,
        )}
        mantenimientosPreventivos={mantenimientosPreventivos.filter(
          (item) => session.rol !== 'Cliente' || item.idCliente === session.idCliente,
        )}
        onClose={() => setSelected(null)}
      />
    </div>
  );
}
