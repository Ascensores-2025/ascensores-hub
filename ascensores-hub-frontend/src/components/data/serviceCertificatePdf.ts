import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import type {
  Llamada,
  Maquina,
  MantenimientoPreventivo,
  MantenimientoCorrectivo,
} from '../../types/modelosDominio';
import { formatDateTime } from '../../utils/dateUtils';
import { emergencyStatus } from '../../utils/emergencyStatus';
export type RealCorrectiveCertificate = ReturnType<
  typeof import('../../api/correctiveContracts').correctiveCertificate
>;
export type CertificateRecord =
  Llamada | MantenimientoPreventivo | MantenimientoCorrectivo | RealCorrectiveCertificate;
export function createServiceCertificatePdf(
  record: CertificateRecord,
  maquina?: Maquina,
  realData = false,
) {
  const maintenance = 'tecnico' in record;
  const corrective = 'descripcion' in record;
  const end = maintenance ? record.fechaFin : undefined;
  const rows: string[][] = [
    ['Inicio', record.fecha ? formatDateTime(record.fecha) : 'No disponible'],
    [
      'Finalizado',
      end
        ? formatDateTime(end)
        : maintenance && record.estado === 'Completado'
          ? 'Por registrar'
          : !maintenance && record.estado === 'Resuelta'
            ? 'Atención finalizada'
            : 'No finalizado',
    ],
    [
      'Servicio',
      maintenance
        ? 'servicio' in record
          ? (record.servicio ?? 'Ascensores')
          : 'Ascensores'
        : 'Emergencias',
    ],
    ['Locación', record.locacion],
    [
      'Máquina',
      ('codigoMaquina' in record ? record.codigoMaquina : undefined) ??
        maquina?.codigo ??
        record.idMaquina,
    ],
    [
      'Ubicación',
      ('ubicacionMaquina' in record ? record.ubicacionMaquina : undefined) ??
        maquina?.nombre ??
        'Por registrar',
    ],
    [
      'estadoOperativo' in record ? 'Estado de llamada' : 'Estado',
      'estadoOperativo' in record ? emergencyStatus(record) : record.estado,
    ],
  ];
  if (corrective)
    rows.push(
      ['Trabajo realizado', record.descripcion],
      ['Distrito', record.distrito],
      // Monto omitido: la fuente de correctivos aún no tiene importes confiables.
      // ['Monto', new Intl.NumberFormat('es-PE', { style: 'currency', currency: 'PEN' }).format(record.monto)],
      ...('observacion' in record && record.observacion
        ? [['Observación', record.observacion]]
        : []),
      [
        'Duración',
        !('duracionMinutos' in record) || record.duracionMinutos == null
          ? 'Por registrar'
          : `${Math.floor(record.duracionMinutos / 60)} h ${String(record.duracionMinutos % 60).padStart(2, '0')} min`,
      ],
    );
  if (maintenance) {
    rows.push(['Técnico', record.tecnico], ['Supervisor', record.supervisor ?? 'Por registrar']);
    if (!corrective && record.estado === 'Pendiente')
      rows.push([
        'Pendiente por',
        ('motivoPendiente' in record ? record.motivoPendiente : undefined) ?? 'Sin desglosar',
      ]);
  } else {
    rows.push(
      ['Tipo / grupo', `${record.tipo} / ${record.grupo}`],
      ['Observación técnica', record.observacion],
      ['Elemento', record.elementoUtilizado],
    );
  }
  const pdf = new jsPDF();
  pdf.setProperties({ title: `Certificado de servicio ${record.id}` });
  pdf.setFontSize(18);
  pdf.text('Certificado de servicio', 14, 20);
  pdf.setFontSize(12);
  pdf.text(
    corrective
      ? 'Mantenimiento correctivo'
      : maintenance
        ? 'Mantenimiento preventivo'
        : 'Atención de emergencia',
    14,
    29,
  );
  pdf.setFontSize(10);
  pdf.text(`N° ${record.id}`, 14, 37);
  autoTable(pdf, {
    startY: 44,
    body: rows,
    theme: 'grid',
    styles: { fontSize: 10, cellPadding: 3, overflow: 'linebreak' },
    columnStyles: { 0: { cellWidth: 44, fontStyle: 'bold', fillColor: [243, 248, 255] } },
    margin: { bottom: 22 },
    didDrawPage: () => {
      pdf.setFontSize(8);
      pdf.setTextColor(90);
      if (!realData)
        pdf.text(
          'Vista previa con datos de demostración del servicio.',
          14,
          pdf.internal.pageSize.getHeight() - 12,
        );
      pdf.setTextColor(0);
    },
  });
  return pdf;
}
