import { Button, Tag } from 'antd';
import { CertificateAction } from '../../components/data/certificateAction';
import type { ColumnaDatos } from '../../components/data/dataTable';
import type { Maquina, MantenimientoPreventivo } from '../../types/modelosDominio';
import { formatDateTime } from '../../utils/dateUtils';
import { getStatusToken } from '../../theme/statusTokens';
import { preventiveStatusColors } from './preventiveSummary';

const heading = (first: string, second: string) => (
  <span className="maintenance-cell-stack">
    <span>{first}</span>
    <span>{second}</span>
  </span>
);
export function maintenanceColumns(
  maquinas: Maquina[],
  openEquipment: (id: string) => void,
  openCertificate: (record: MantenimientoPreventivo) => void,
): ColumnaDatos<MantenimientoPreventivo>[] {
  const machine = (row: MantenimientoPreventivo) =>
    maquinas.find((item) => item.id === row.idMaquina);
  return [
    { key: 'id', filterable: true, width: 70, label: 'N°' },
    {
      key: 'fecha',
      width: 165,
      label: heading('Inicio', 'Finalizado'),
      render: (row) => (
        <span className="maintenance-cell-stack maintenance-dates">
          <span>{formatDateTime(row.fecha)}</span>
          <span>
            {row.fechaFin
              ? formatDateTime(row.fechaFin)
              : row.estado === 'Completado'
                ? 'Por registrar'
                : 'No finalizado'}
          </span>
        </span>
      ),
    },
    {
      key: 'servicio',
      filterable: true,
      filterText: (row) => row.servicio ?? 'Ascensores',
      width: 95,
      label: 'Servicio',
      render: (row) => row.servicio ?? 'Ascensores',
    },
    { key: 'locacion', width: 120, label: 'Locación' },
    {
      key: 'idMaquina',
      width: 100,
      label: heading('Máquina', 'Ubicación'),
      sortValue: (row) => row.codigoMaquina ?? machine(row)?.codigo ?? row.idMaquina,
      render: (row) => (
        <span className="maintenance-cell-stack maintenance-machine">
          <Button
            type="link"
            size="small"
            className="compact-machine-link"
            onClick={() => openEquipment(row.idMaquina)}
          >
            {row.codigoMaquina ?? machine(row)?.codigo ?? row.idMaquina}
          </Button>
          <small>{row.ubicacionMaquina ?? machine(row)?.nombre ?? 'Por registrar'}</small>
        </span>
      ),
    },
    {
      key: 'estado',
      width: 140,
      label: 'Estado',
      render: (row) => (
        <Tag
          className="maintenance-status"
          variant="filled"
          title={row.motivoPendiente}
          style={{
            color: preventiveStatusColors[row.estado],
            background:
              row.estado === 'Pendiente' ? '#fff4e5' : getStatusToken(row.estado).background,
          }}
        >
          {row.estado === 'Pendiente' ? (row.motivoPendiente ?? 'Pendiente') : row.estado}
        </Tag>
      ),
    },
    {
      key: 'tecnico',
      width: 110,
      label: heading('Técnico', 'Supervisor'),
      render: (row) => (
        <span className="maintenance-cell-stack maintenance-people">
          <span aria-label={`Técnico: ${row.tecnico}`}>{row.tecnico}</span>
          <span aria-label={`Supervisor: ${row.supervisor ?? 'Por registrar'}`}>
            {row.supervisor ?? 'Por registrar'}
          </span>
        </span>
      ),
    },
    {
      key: 'actions',
      width: 120,
      label: 'Acciones',
      render: (row) => (
        <CertificateAction reference={row.id} onClick={() => openCertificate(row)} />
      ),
    },
  ];
}
