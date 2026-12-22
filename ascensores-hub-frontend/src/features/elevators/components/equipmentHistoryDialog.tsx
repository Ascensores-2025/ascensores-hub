import { useEffect, useState } from 'react';
import { Alert, Button, Modal, Segmented, Spin, Tooltip } from 'antd';
import type {
  Maquina,
  Llamada,
  MantenimientoPreventivo,
  MantenimientoCorrectivo,
} from '../../../types/modelosDominio';
import { DataTable } from '../../../components/data/dataTable';
import { StatusBadge } from '../../../components/feedback/statusBadge';
import { portalRepository } from '../../../api/portalRepository';
import { useLimaToday } from '../../../hooks/useLimaToday';
import { downloadMachineHistory, reportDownloadError } from '../../../api/portalDownloads';
import { equipmentHistory, equipmentAge, type TipoServicioEquipo } from '../utils/equipmentHistory';
import { formatDate } from '../../../utils/dateUtils';
import type { MachineDetail, PreventiveRecord } from '../../../api/portalRepository';
import './equipmentHistoryDialog.css';

export function EquipmentHistoryDialog({
  maquinas,
  llamadas,
  mantenimientosPreventivos,
  preventivosActuales,
  onClose,
}: {
  maquinas: Maquina | null;
  llamadas: Llamada[];
  mantenimientosPreventivos: MantenimientoPreventivo[];
  preventivosActuales?: PreventiveRecord[];
  onClose: () => void;
}) {
  const today = useLimaToday();
  const todayKey = `${today.anio}-${String(today.mes).padStart(2, '0')}-${String(today.dia).padStart(2, '0')}`;
  const [correctivos, setCorrectivos] = useState<MantenimientoCorrectivo[]>([]);
  const [detail, setDetail] = useState<MachineDetail | null>(null);
  const [tipos, setTipos] = useState<TipoServicioEquipo[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [attempt, setAttempt] = useState(0);
  const id = maquinas?.id;
  const clientId = maquinas?.idCliente;
  useEffect(() => {
    setTipos([]);
    setCorrectivos([]);
    setDetail(null);
    setError('');
    if (!id) return;
    let active = true;
    const controller = new AbortController();
    setLoading(true);
    const normalized = /^\d+$/.test(id);
    const load = normalized
      ? portalRepository.obtenerFichaMaquina(id, controller.signal).then((row) => {
          if (active) setDetail(row);
        })
      : portalRepository.listarMantenimientosCorrectivos().then((rows) => {
          if (active) setCorrectivos(rows.filter((row) => row.idMaquina === id && row.idCliente === clientId));
        });
    load
      .catch(() => {
        if (active) setError('No se pudo cargar la ficha y el historial de la máquina.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
      controller.abort();
    };
  }, [id, clientId, attempt]);
  const normalized = !!id && /^\d+$/.test(id);
  const currentDetail = detail?.id === id ? detail : null;
  const machine = maquinas && currentDetail ? { ...maquinas, ...currentDetail } : maquinas;
  const history = normalized ? currentDetail?.historial ?? [] : maquinas
    ? equipmentHistory(maquinas, llamadas, [...mantenimientosPreventivos, ...(preventivosActuales ?? [])], correctivos)
    : [];
  const preventiveRowsArePartial = !normalized && preventivosActuales !== undefined;
  const visibleHistory = history.filter((row) => !tipos.length || tipos.includes(row.tipo));
  const services = history.filter(
    (row) => row.tipo !== 'Emergencia' && row.fecha.slice(0, 10) <= todayKey,
  );
  const technician = normalized ? currentDetail?.tecnico : machine?.tecnico || services.find((row) => row.tecnico)?.tecnico;
  const supervisor = normalized ? currentDetail?.supervisor : machine?.supervisor || services.find((row) => row.supervisor)?.supervisor;
  const capacity = [
    machine?.capacidadKg ? `${machine.capacidadKg} kg` : 'No definido',
    machine?.capacidadPersonas ? `${machine.capacidadPersonas} personas` : '',
  ]
    .filter(Boolean)
    .join(' · ');
  const details = [
    ['Marca', machine?.marca?.trim() || 'No definido'],
    ['Modelo', machine?.modelo],
    ['Supervisor · último servicio', supervisor],
    ['Técnico · último servicio', technician],
    ['Antigüedad', equipmentAge(machine?.fechaInstalacion, todayKey, machine?.edad, machine?.anioInstalacion)],
    ['Capacidad', capacity],
    [
      machine?.fechaInstalacion ? 'Fecha de instalación' : 'Año de instalación',
      machine?.fechaInstalacion ? formatDate(machine.fechaInstalacion) : machine?.anioInstalacion ? String(machine.anioInstalacion) : 'No definido',
    ],
    ['Categoría', machine?.categoria],
    ['Último mantenimiento', machine?.ultimoMantenimiento ? formatDate(machine.ultimoMantenimiento) : '—'],
  ];
  return (
    <Modal
      open={!!maquinas}
      onCancel={onClose}
      title={`Ficha de máquina · ${maquinas?.codigo ?? ''}`}
      width={980}
      className="equipment-history-dialog"
      styles={{ body: { maxHeight: 'calc(100dvh - 200px)', overflowY: 'auto', paddingRight: 4 } }}
      footer={[
        <Button
          key="download"
          disabled={loading || !!error || !visibleHistory.length || !normalized}
          onClick={() => id && void downloadMachineHistory(id, tipos).catch(reportDownloadError)}
        >
          {!normalized ? 'Descarga no disponible' : 'Descargar historial'}
        </Button>,
        <Button key="close" type="primary" onClick={onClose}>
          Cerrar
        </Button>,
      ]}
    >
      <div className="equipment-sheet-context">
        <div>
          <strong>{maquinas?.nombre}</strong>
          <p>{maquinas?.locacion}</p>
        </div>
        <StatusBadge status={machine?.estado ?? ''} />
      </div>
      <dl className="equipment-sheet-details">
        {details.map(([label, value]) => (
          <div key={label}>
            <dt>{label}</dt>
            <dd>{value || 'No registrado'}</dd>
          </div>
        ))}
      </dl>
      <section aria-label="Historial del ascensor">
        <h3>Historial del ascensor</h3>
        <div className="shared-filter-scope equipment-history-filters">
          {preventiveRowsArePartial && <p role="note">La lista preventiva muestra solo los registros de la consulta actual, que está paginada. La descarga completa no está disponible desde esta ficha.</p>}
          <Segmented
            aria-label="Tipo de servicio del historial"
            value={tipos[0] ?? 'Todos'}
            onChange={(value) => setTipos(value === 'Todos' ? [] : [value as TipoServicioEquipo])}
            options={[
              { value: 'Todos', label: 'Todos' },
              { value: 'Preventivo', label: 'Preventivos' },
              { value: 'Correctivo', label: 'Correctivos' },
              { value: 'Emergencia', label: 'Emergencias' },
            ]}
          />
          <p aria-live="polite">
            {visibleHistory.length} registros
            {tipos.length ? ' en los servicios seleccionados' : ' en el historial'}
          </p>
        </div>
        {error && (
          <Alert
            type="error"
            title={error}
            action={
              <Button size="small" onClick={() => setAttempt((value) => value + 1)}>
                Reintentar
              </Button>
            }
          />
        )}
        {loading ? (
          <div className="equipment-history-loading" role="status">
            <Spin />
            <span>Cargando historial…</span>
          </div>
        ) : (
          <DataTable
            initialPageSize={12}
            key={`${id}:${tipos.join(',')}`}
            rows={visibleHistory}
            getRowId={(row) => row.key}
            columns={[
              { key: 'fecha', label: 'Fecha', render: (row) => formatDate(row.fecha) },
              { key: 'tipo', label: 'Servicio' },
              { key: 'id', label: 'N°' },
              { key: 'detalle', label: 'Detalle', render: (row) => <Tooltip title={row.detalle}><span className="equipment-history-detail" tabIndex={0}>{row.detalle.length > 60 ? `${row.detalle.slice(0, 60)}…` : row.detalle}</span></Tooltip> },
              {
                key: 'estado',
                label: 'Estado',
                render: (row) => <StatusBadge status={row.estado} />,
              },
            ]}
            emptyMessage={
              tipos.length
                ? 'Prueba otro tipo de servicio o restablece los filtros.'
                : 'Este ascensor aún no tiene actividades registradas.'
            }
            emptyTitle="Sin actividades para esta selección"
            onResetFilters={tipos.length ? () => setTipos([]) : undefined}
          />
        )}
      </section>
    </Modal>
  );
}
