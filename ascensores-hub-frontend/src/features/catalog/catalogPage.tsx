import { useRemoteResource } from '../../hooks/useRemoteResource';
import { portalRepository } from '../../api/portalRepository';
import { machinesFromFilters } from '../../api/dashboardContracts';
import { FilterGrid, FilterField, FilterSelect } from '../../components/filters/filterControls';
import { useEffect, useMemo, useState } from 'react';
import { Link, useOutletContext } from 'react-router-dom';
import bcpLogo from '../../../assets/logo/bcp.svg';
import { Alert, Button, ConfigProvider, Segmented } from 'antd';
import { periodLabel } from '../../utils/periodFilters';
import {
  ArrowRight,
  ArrowUpRight,
  Building2,
  CalendarCheck2,
  CircleCheck,
  RotateCcw,
  TriangleAlert,
  Wrench,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type { Maquina, Sesion } from '../../types/modelosDominio';
import { usePageLoading } from '../../hooks/usePageLoading';
import { useViewState } from '../../hooks/useViewState';
import { useLimaToday } from '../../hooks/useLimaToday';
import { ChartCard } from '../../components/charts/chartCard';
import { DataTable } from '../../components/data/dataTable';
import { EmptyState } from '../../components/feedback/emptyState';
import { StatusBadge } from '../../components/feedback/statusBadge';
import { EquipmentHistoryDialog } from '../elevators/components/equipmentHistoryDialog';
import { chartAxisTick, chartTokens, chartTooltipStyle } from '../../theme/chartTokens';
import { getStatusToken } from '../../theme/statusTokens';
import { formatDate, formatDateTime } from '../../utils/dateUtils';
import { calcularResumen, type DatosResumen, type FiltrosResumen } from './resumenAnalytics';
import './resumen.css';

const accesos = [
  {
    titulo: 'Emergencias',
    descripcion: 'Llamadas y seguimiento',
    ruta: '/emergencias',
    icono: TriangleAlert,
  },
  {
    titulo: 'Preventivos',
    descripcion: 'Programación y cumplimiento',
    ruta: '/preventivos',
    icono: CalendarCheck2,
  },
  { titulo: 'Correctivos', descripcion: 'Trabajos y avances', ruta: '/correctivos', icono: Wrench },
  {
    titulo: 'Máquinas',
    descripcion: 'Inventario e historial',
    ruta: '/maquinas',
    icono: Building2,
  },
];
const datosIniciales: DatosResumen = {
  maquinas: [],
  llamadas: [],
  preventivos: [],
  correctivos: [],
};

export function CatalogPage({ session }: { session: Sesion }) {
  const hoy = useLimaToday();
  const { setResumenEsBcp } = useOutletContext<{ setResumenEsBcp: (value: boolean) => void }>();
  const fechaHoy = `${hoy.anio}-${String(hoy.mes).padStart(2, '0')}-${String(hoy.dia).padStart(2, '0')}`;
  const periodoActual = fechaHoy.slice(0, 7);
  const [filtros, establecerFiltros] = useViewState<FiltrosResumen>('filtrosResumen', {
    idCliente: '',
    locaciones: [],
    periodo: periodoActual,
  });
  const [tipoActividad, establecerTipoActividad] = useViewState('tipoActividadResumen', 'Todas');
  const [equipoSeleccionado, seleccionarEquipo] = useState<Maquina | null>(null);
  const storedPeriod = Array.isArray(filtros.periodo) ? filtros.periodo[0] : filtros.periodo;
  const periodo = storedPeriod || periodoActual;
  const [selectedYear, selectedMonth] = periodo.split('-');
  const cambiarPeriodo = (year: string, month: string) => {
    establecerFiltros((current) => ({ ...current, periodo: `${year}-${month}` }));
  };
  const [attempt, setAttempt] = useState(0);
  const params = new URLSearchParams({ periodo, incluir_filtros: 'true' });
  const clienteSolicitado = session.rol === 'Cliente' ? session.idCliente : filtros.idCliente;
  if (clienteSolicitado) params.set('cliente_id', clienteSolicitado);
  for (const id of filtros.locaciones) params.append('local_ids', id);
  const overview = useRemoteResource(portalRepository.cargarResumen, params.toString(), attempt);
  const metadata = overview.data?.filtros ?? null;
  const clienteActivo = String(overview.data?.cliente_id ?? '');
  const cargando = overview.loading;
  usePageLoading(cargando);
  const locaciones = useMemo(() => {
    const ids = new Set(metadata?.locaciones.map((local) => String(local.id_local)));
    return filtros.locaciones.filter((id) => ids.has(id));
  }, [metadata, filtros.locaciones]);
  const datos = useMemo(() => ({ ...datosIniciales, maquinas: machinesFromFilters(metadata) }), [metadata]);
  const resumen = useMemo(
    () => calcularResumen(datos, session, { idCliente: clienteActivo, locaciones, periodo }, fechaHoy, overview.data),
    [datos, session, clienteActivo, locaciones, fechaHoy, periodo, overview.data],
  );
  const clienteSeleccionado = metadata?.clientes.find((cliente) => String(cliente.id) === clienteActivo);
  const nombreCliente = clienteSeleccionado?.nombre;
  const esBcp = clienteSeleccionado?.numero_documento === '20100047218';
  const locacionesDisponibles = metadata?.locaciones ?? [];
  useEffect(() => {
    setResumenEsBcp(esBcp);
  }, [esBcp, setResumenEsBcp]);
  const tituloPeriodo = periodLabel(periodo);
  const ultimoPeriodo = periodo;
  const operativos = resumen.distribucion.find((item) => item.estado === 'Operativo')!.cantidad;
  const parados = resumen.distribucion.find((item) => item.estado === 'Parado')!.cantidad;
  const provisionales = resumen.distribucion.find(
    (item) => item.estado === 'Provisional',
  )!.cantidad;
  const sinRegistrar = resumen.distribucion.find((item) => item.estado === 'Sin registrar')!.cantidad;
  const porcentajeOperativo = resumen.maquinas.length
    ? Math.round((operativos / resumen.maquinas.length) * 100)
    : 0;
  const actividad = resumen.actividad
    .filter((fila) => tipoActividad === 'Todas' || fila.tipo === tipoActividad)
    .slice(0, 6);
  const buscarEquipo = (id: string) => resumen.maquinas.find((equipo) => equipo.id === id);
  const diasParado = (fecha?: string) => {
    if (!fecha) return null;
    const [anio, mes, dia] = fecha.split('-').map(Number);
    const inicio = Date.UTC(anio!, mes! - 1, dia!);
    return Number.isFinite(inicio)
      ? Math.max(0, Math.floor((Date.UTC(hoy.anio, hoy.mes - 1, hoy.dia) - inicio) / 86_400_000))
      : null;
  };
  const indicadores = [
    {
      etiqueta: 'Equipos operativos',
      valor: `${operativos} / ${resumen.maquinas.length}`,
      detalle: `${porcentajeOperativo}% del inventario actual`,
      icono: Building2,
      tono: 'azul',
      ruta: '/maquinas',
    },
    {
      etiqueta: 'Llamadas pendientes',
      valor: resumen.llamadasAbiertas,
      detalle: `${resumen.totalLlamadas} llamadas en el período`,
      icono: TriangleAlert,
      tono: 'naranja',
      ruta: '/emergencias',
    },
    {
      etiqueta: 'Cumplimiento preventivo',
      valor:
        resumen.avancePreventivo.porcentaje === null
          ? '—'
          : `${resumen.avancePreventivo.porcentaje}%`,
      detalle: `${resumen.avancePreventivo.completados} de ${resumen.avancePreventivo.total} completados`,
      icono: CalendarCheck2,
      tono: 'verde',
      ruta: '/preventivos',
    },
    {
      etiqueta: 'Correctivos en el período',
      valor: `${resumen.avanceCorrectivo.total}`,
      detalle:
        resumen.avanceCorrectivo.total === 0
          ? 'Sin correctivos en el período'
          : `en total`,
      icono: Wrench,
      tono: 'violeta',
      ruta: '/correctivos',
    },
  ];
  if (overview.error) return <div className="resumen-page"><Alert type="error" title="No se pudo cargar el resumen." showIcon action={<Button onClick={() => setAttempt((value) => value + 1)}>Reintentar</Button>} /></div>;
  return (
    <ConfigProvider componentSize="middle">
      <div className="resumen-page">
        {!cargando && metadata && !metadata.contenido_disponible && <Alert type="info" showIcon title="Todavía no hay datos de actividad disponibles para este resumen." />}
        <section className="resumen-contexto shared-filter-scope" aria-label="Filtros del resumen">
          <div className="resumen-contexto-encabezado">
            <div className="resumen-contexto-titulo">
              <span className="resumen-kicker">VISIÓN GENERAL DEL SERVICIO</span>
              <h2>{nombreCliente || 'Toda tu operación, en un solo lugar'}</h2>
              <p>Estado actual de tus máquinas y seguimiento de la actividad del período.</p>
            </div>
            {esBcp && <img className="resumen-cliente-logo" src={bcpLogo} alt="" />}
          </div>
          <FilterGrid className="resumen-filtros">
            {session.rol === 'Administrador' && (
              <FilterField label="Cliente">
                <FilterSelect
                  aria-label="Cliente del resumen"
                  showSearch
                  optionFilterProp="label"
                  labelRender={({ label }) => label ?? 'Cliente no disponible'}
                  notFoundContent="No hay clientes activos que coincidan."
                  value={clienteActivo || undefined}
                  disabled={cargando || !metadata}
                  onChange={(idCliente) =>
                    establecerFiltros((anterior) => ({ ...anterior, idCliente, locaciones: [] }))
                  }
                  options={(metadata?.clientes ?? []).map((cliente) => ({ value: String(cliente.id), label: cliente.nombre }))}
                />
              </FilterField>
            )}
            <FilterField label="Año">
              <FilterSelect aria-label="Año del resumen" value={selectedYear}
                options={(metadata?.anios ?? [hoy.anio]).map((year) => ({ value: String(year), label: String(year) }))}
                onChange={(year: string) => cambiarPeriodo(year, selectedMonth ?? String(hoy.mes).padStart(2, '0'))} />
            </FilterField>
            <FilterField label="Mes">
              <FilterSelect aria-label="Mes del resumen" value={selectedMonth}
                options={Array.from({ length: 12 }, (_, index) => ({
                  value: String(index + 1).padStart(2, '0'),
                  label: new Intl.DateTimeFormat('es-PE', { month: 'long', timeZone: 'UTC' }).format(Date.UTC(2000, index, 1)),
                }))}
                onChange={(month: string) => cambiarPeriodo(selectedYear ?? String(hoy.anio), month)} />
            </FilterField>
            <FilterField label="Locación">
              <FilterSelect
                aria-label="Locación del resumen"
                mode="multiple"
                value={locaciones}
                placeholder="Todas las locaciones"
                options={locacionesDisponibles.map((local) => ({ value: String(local.id_local), label: local.nombre }))}
                disabled={cargando || !metadata}
                onChange={(locaciones: string[]) =>
                  establecerFiltros((anterior) => ({ ...anterior, locaciones }))
                }
              />
            </FilterField>
            <Button
              className="resumen-restablecer"
              type="text"
              icon={<RotateCcw size={14} aria-hidden="true" />}
              onClick={() =>
                establecerFiltros({ idCliente: '', locaciones: [], periodo: periodoActual })
              }
            >
              Restablecer
            </Button>
          </FilterGrid>
          <div className="resumen-contexto-pie">
            <span>
              <i aria-hidden="true" />
              {resumen.maquinas.length} máquinas ·{' '}
              {new Set(resumen.maquinas.map((equipo) => equipo.locacion)).size} locaciones
            </span>
            <span>
              <strong>Período seleccionado: {tituloPeriodo}</strong> <span className="resumen-separador">·</span> Última llamada:{' '}
              {resumen.ultimaLlamada ? formatDate(resumen.ultimaLlamada) : 'Sin registros'}
            </span>
          </div>
        </section>
        <section className="resumen-indicadores" aria-label="Indicadores del resumen">
          {indicadores.map((indicador) => (
            <Link
              key={indicador.etiqueta}
              to={indicador.ruta}
              state={indicador.etiqueta === 'Llamadas pendientes' ? { estado: 'Pendiente', idCliente: clienteActivo, locaciones, periodo } : undefined}
              className={`resumen-indicador resumen-tono-${indicador.tono}`}
            >
              <div className="resumen-indicador-cabecera">
                <span>{indicador.etiqueta}</span>
                <indicador.icono size={18} aria-hidden="true" />
              </div>
              <strong>{indicador.valor}</strong>
              <div className="resumen-indicador-pie">
                <span>{indicador.detalle}</span>
                <ArrowUpRight size={15} aria-hidden="true" />
              </div>
            </Link>
          ))}
        </section>
        <div className="resumen-graficos">
          <section className="resumen-panel resumen-panel-estado" aria-labelledby="resumen-estado-titulo">
            <header className="resumen-panel-cabecera">
              <div>
                <h2 id="resumen-estado-titulo">Estado de las máquinas</h2>
                <p>Inventario actual de la selección</p>
              </div>
              <Link to="/maquinas" aria-label="Ver inventario de máquinas">
                <ArrowUpRight size={18} aria-hidden="true" />
              </Link>
            </header>
            {resumen.maquinas.length ? (
              <div className="resumen-flota">
                <div
                  className="resumen-donut"
                  role="img"
                  aria-label={resumen.distribucion
                    .map((item) => `${item.estado}: ${item.cantidad}`)
                    .join('. ')}
                >
                  <ResponsiveContainer width="100%" height="100%" minWidth={0}>
                    <PieChart accessibilityLayer>
                      <Pie
                        data={resumen.distribucion.map((item) => ({
                          ...item,
                          fill: getStatusToken(item.estado).color,
                        }))}
                        dataKey="cantidad"
                        nameKey="estado"
                        innerRadius="72%"
                        outerRadius="94%"
                        stroke="white"
                        strokeWidth={3}
                        isAnimationActive={false}
                      />
                      <Tooltip
                        contentStyle={chartTooltipStyle}
                        formatter={(valor) => [valor, 'Máquinas']}
                      />
                    </PieChart>
                  </ResponsiveContainer>
                  <div className="resumen-donut-centro" aria-hidden="true">
                    <strong>{resumen.maquinas.length}</strong>
                    <span>máquinas</span>
                  </div>
                </div>
                <ul className="resumen-leyenda">
                  {resumen.distribucion.map((item) => (
                    <li key={item.estado}>
                      <span>
                        <i
                          style={{ background: getStatusToken(item.estado).color }}
                          aria-hidden="true"
                        />
                        {item.estado}
                      </span>
                      <strong>{item.cantidad}</strong>
                    </li>
                  ))}
                </ul>
              </div>
            ) : (
              <EmptyState
                compact
                title="Sin máquinas en esta selección"
                description="Prueba otro cliente o locación."
              />
            )}
          </section>
          <section
            className="resumen-panel resumen-panel-prioridad"
            aria-labelledby="resumen-prioridad-titulo"
          >
            <header className="resumen-panel-cabecera">
              <div>
                <h2 id="resumen-prioridad-titulo">Equipos que requieren atención</h2>
                <p>
                  <Link to="/maquinas" state={{ estado: 'Parado', idCliente: clienteActivo, locaciones }}>{parados} parados</Link> · {provisionales} {provisionales === 1 ? 'provisional' : 'provisionales'} · {sinRegistrar} sin registrar · Revisa los casos más
                  antiguos
                </p>
              </div>
              <span className="resumen-prioridad-icono">
                <TriangleAlert size={18} aria-hidden="true" />
              </span>
            </header>
            {resumen.prioridades.length ? (
              <ul className="resumen-prioridades">
                {resumen.prioridades.slice(0, 4).map((equipo) => (
                  <li key={equipo.id}>
                    <button type="button" onClick={() => seleccionarEquipo(equipo)}>
                      <span className="resumen-equipo">
                        <strong>
                          {equipo.codigo} <span>{equipo.nombre}</span>
                        </strong>
                        <small>{equipo.locacion}</small>
                      </span>
                      <span className="resumen-prioridad-estado">
                        {equipo.estadoResumen === 'Parado' &&
                          diasParado(equipo.fechaInicioInoperatividad) !== null && (
                            <strong className="resumen-prioridad-dias">
                              {diasParado(equipo.fechaInicioInoperatividad)}{' '}
                              {diasParado(equipo.fechaInicioInoperatividad) === 1
                                ? 'día'
                                : 'días'}{' '}
                              parado
                            </strong>
                          )}
                        <StatusBadge status={equipo.estado} />
                        <small>
                          {equipo.estadoResumen === 'Parado'
                            ? diasParado(equipo.fechaInicioInoperatividad) !== null
                              ? `Desde ${formatDate(equipo.fechaInicioInoperatividad!)}`
                              : 'Inicio sin registrar'
                            : 'Seguimiento operativo'}
                        </small>
                      </span>
                      <ArrowUpRight size={15} aria-hidden="true" />
                    </button>
                  </li>
                ))}
              </ul>
            ) : (
              <div className="resumen-sin-prioridades">
                <CircleCheck size={28} aria-hidden="true" />
                <strong>
                  {resumen.maquinas.length
                    ? 'Todos los equipos están operativos'
                    : 'Sin equipos en la selección'}
                </strong>
                <p>
                  {resumen.maquinas.length
                    ? 'No hay equipos parados ni provisionales en este contexto.'
                    : 'Selecciona otro cliente o locación.'}
                </p>
              </div>
            )}
            {resumen.prioridades.length > 4 && (
              <Link className="resumen-enlace" to="/maquinas">
                Consultar los {resumen.prioridades.length} equipos en el inventario{' '}
                <ArrowRight size={14} aria-hidden="true" />
              </Link>
            )}
          </section>
        </div>
        <ChartCard
          title="Evolución de emergencias"
          subtitle={`Llamadas registradas · últimos 12 meses hasta ${ultimoPeriodo}`}
          className="resumen-evolucion"
        >
          {resumen.evolucion.some((punto) => punto.cantidad > 0) ? (
            <>
              <div
                className="resumen-evolucion-plot"
                role="img"
                aria-label="Cantidad de llamadas registradas por mes en los últimos 12 meses"
              >
                <ResponsiveContainer width="100%" height="100%" minWidth={0}>
                  <BarChart
                    data={resumen.evolucion}
                    margin={{ top: 8, right: 12, bottom: 0, left: -24 }}
                    accessibilityLayer
                  >
                    <CartesianGrid stroke={chartTokens.grid} vertical={false} />
                    <XAxis
                      dataKey="etiqueta"
                      interval="preserveStartEnd"
                      minTickGap={20}
                      tick={chartAxisTick}
                      tickLine={false}
                      axisLine={false}
                    />
                    <YAxis
                      allowDecimals={false}
                      tick={chartAxisTick}
                      tickLine={false}
                      axisLine={false}
                    />
                    <Tooltip
                      contentStyle={chartTooltipStyle}
                      formatter={(valor) => [valor, 'Llamadas']}
                      cursor={{ fill: '#16549a08' }}
                    />
                    <Bar
                      dataKey="cantidad"
                      name="Llamadas"
                      fill={chartTokens.blue}
                      radius={[4, 4, 0, 0]}
                      maxBarSize={36}
                      isAnimationActive={false}
                    />
                  </BarChart>
                </ResponsiveContainer>
              </div>
              <table className="chart-sr-only">
                <caption>Llamadas registradas por mes</caption>
                <tbody>
                  {resumen.evolucion.map((fila) => (
                    <tr key={fila.periodo}>
                      <th>{fila.periodo}</th>
                      <td>{fila.cantidad}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </>
          ) : (
            <EmptyState
              chart
              title="Sin llamadas en los últimos 12 meses"
              description="Selecciona otro período, cliente o locación."
            />
          )}
        </ChartCard>
        {session.rol === 'Administrador' && (
        <section
          className="resumen-panel compact-detail-panel"
          aria-labelledby="resumen-actividad-titulo"
        >
          <header className="resumen-panel-cabecera">
            <div>
              <h2 id="resumen-actividad-titulo">Actividad reciente</h2>
              <p>Últimos seis registros con fecha hasta {formatDate(fechaHoy)}</p>
            </div>
            <Segmented
              aria-label="Tipo de actividad del resumen"
              value={tipoActividad}
              onChange={(valor) => establecerTipoActividad(String(valor))}
              options={['Todas', 'Emergencia', 'Preventivo', 'Correctivo']}
            />
          </header>
          <DataTable
            rows={actividad}
            getRowId={(fila) => fila.id}
            emptyTitle="Sin actividad en esta selección"
            emptyMessage="Prueba otro período, cliente o locación."
            onResetFilters={() => {
              establecerFiltros({ idCliente: '', locaciones: [], periodo: periodoActual });
              establecerTipoActividad('Todas');
            }}
            columns={[
              { key: 'fecha', label: 'Fecha', render: (fila) => formatDateTime(fila.fecha) },
              {
                key: 'tipo',
                label: 'Servicio',
                render: (fila) => (
                  <span className={`resumen-tipo resumen-tipo-${fila.tipo.toLowerCase()}`}>
                    {fila.tipo}
                  </span>
                ),
              },
              {
                key: 'idMaquina',
                label: 'Máquina / ubicación',
                render: (fila) => {
                  const equipo = buscarEquipo(fila.idMaquina);
                  return (
                    <span className="resumen-equipo resumen-equipo-celda">
                      <Button
                        className="compact-machine-link"
                        type="link"
                        disabled={!equipo}
                        onClick={() => equipo && seleccionarEquipo(equipo)}
                      >
                        {equipo?.codigo ?? fila.idMaquina}
                      </Button>
                      <small>{equipo?.nombre ?? 'Ubicación sin registrar'}</small>
                    </span>
                  );
                },
              },
              { key: 'locacion', label: 'Locación' },
              {
                key: 'estado',
                label: 'Estado de actividad',
                render: (fila) => <StatusBadge status={fila.estado} />,
              },
            ]}
          />
        </section>
        )}
        <nav className="resumen-accesos" aria-label="Accesos a módulos">
          {accesos.map((acceso) => (
            <Link key={acceso.ruta} to={acceso.ruta}>
              <span className="resumen-acceso-icono">
                <acceso.icono size={18} aria-hidden="true" />
              </span>
              <span>
                <strong>{acceso.titulo}</strong>
                <small>{acceso.descripcion}</small>
              </span>
              <ArrowUpRight size={16} aria-hidden="true" />
            </Link>
          ))}
        </nav>
        <EquipmentHistoryDialog
          maquinas={equipoSeleccionado}
          llamadas={datos.llamadas.filter(
            (fila) => session.rol !== 'Cliente' || fila.idCliente === session.idCliente,
          )}
          mantenimientosPreventivos={datos.preventivos.filter(
            (fila) => session.rol !== 'Cliente' || fila.idCliente === session.idCliente,
          )}
          onClose={() => seleccionarEquipo(null)}
        />
      </div>
    </ConfigProvider>
  );
}
