import { useEffect, useState } from 'react';
import { Alert, Button, Modal } from 'antd';
import { Download, ExternalLink } from 'lucide-react';
import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import { formatDateTime } from '../../utils/dateUtils';
import type { PreventiveRecord } from '../../api/portalRepository';

const display = (value: string | null) => value ? formatDateTime(value) : 'No registrado';
export function createPreventiveCertificatePdf(record: PreventiveRecord) {
  const pdf = new jsPDF();
  pdf.setProperties({ title: `Certificado de servicio ${record.numero_registro}` });
  pdf.setFontSize(18);
  pdf.text('Certificado de servicio', 14, 20);
  pdf.setFontSize(12);
  pdf.text('Mantenimiento preventivo', 14, 29);
  pdf.setFontSize(10);
  pdf.text(`N° ${record.numero_registro}`, 14, 37);
  autoTable(pdf, {
    startY: 44,
    body: [
      ['Cliente', record.cliente], ['Locación', record.local], ['Máquina', record.maquina], ['Unidad', record.unidad],
      ['Servicio', record.servicio ?? record.tipo_mantenimiento], ['Estado', record.estado ?? 'Sin estado'],
      ['Técnico', record.tecnico ?? 'No registrado'], ['Supervisor', record.supervisor ?? 'No registrado'],
      ['Programada inicio', display(record.fecha_prog_inicio)], ['Programada fin', display(record.fecha_prog_fin)],
      ['Emisión', display(record.fecha_emision)], ['Llegada', display(record.fecha_llegada)], ['Salida', display(record.fecha_salida)],
      ['Observación', record.observacion ?? 'No registrada'],
    ],
    theme: 'grid',
    styles: { fontSize: 10, cellPadding: 3, overflow: 'linebreak' },
    columnStyles: { 0: { cellWidth: 48, fontStyle: 'bold', fillColor: [243, 248, 255] } },
  });
  return pdf;
}

export function PreventiveCertificateDialog({ record, onClose }: { record: PreventiveRecord | null; onClose: () => void }) {
  const [document, setDocument] = useState<{ record: PreventiveRecord; url: string } | null>(null);
  const [error, setError] = useState(false);
  useEffect(() => {
    setDocument(null); setError(false);
    if (!record) return;
    let url: string | undefined;
    try {
      url = URL.createObjectURL(createPreventiveCertificatePdf(record).output('blob'));
      setDocument({ record, url });
    } catch { setError(true); }
    return () => { if (url) URL.revokeObjectURL(url); };
  }, [record]);
  if (!record) return null;
  const url = document?.record === record ? document.url : undefined;
  const fileName = `certificado-preventivo-${record.numero_registro}.pdf`;
  return <Modal open title={`Certificado de servicio · ${record.numero_registro}`} onCancel={onClose} width={1000} footer={[
    <Button key="close" onClick={onClose}>Cerrar</Button>,
    <Button key="open" href={url} target="_blank" rel="noopener noreferrer" disabled={!url} icon={<ExternalLink size={16} />}>Abrir PDF</Button>,
    <Button key="download" type="primary" href={url} download={fileName} disabled={!url} icon={<Download size={16} />}>Descargar PDF</Button>,
  ]}>
    {error ? <Alert type="error" showIcon title="No se pudo generar el certificado PDF." /> : url ? <object className="service-certificate-pdf" data={url} type="application/pdf" aria-label={`Certificado ${record.numero_registro}`}><p>El navegador no puede mostrar el PDF. <a href={url} target="_blank" rel="noopener noreferrer">Abrir certificado</a>.</p></object> : <p role="status">Preparando PDF…</p>}
  </Modal>;
}
