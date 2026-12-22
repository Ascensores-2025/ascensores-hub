import { useEffect, useState } from 'react';
import { Button, Modal } from 'antd';
import { Download, ExternalLink } from 'lucide-react';
import { ApiError } from '../../api/portalRepository';
import { loadCertificate, type ActivityDataset } from '../../api/portalDownloads';
import { EmptyState } from '../feedback/emptyState';
import './serviceCertificate.css';

type CertificateResult = {
  dataset: ActivityDataset;
  taskNumber: number | string;
  attempt: number;
} & ({ status: 'ready'; url: string } | { status: 'missing' | 'error' });

export function ServiceCertificateDialog({ dataset, taskNumber, onClose }: {
  dataset: ActivityDataset;
  taskNumber?: number | string;
  onClose: () => void;
}) {
  const [result, setResult] = useState<CertificateResult | null>(null);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    setResult(null);
    if (taskNumber === undefined) return;
    const controller = new AbortController();
    const request = { taskNumber, dataset, attempt };
    let url: string | undefined;
    void loadCertificate(dataset, taskNumber, controller.signal).then((pdf) => {
      if (controller.signal.aborted) return;
      if (!pdf.size || pdf.type !== 'application/pdf') {
        setResult({ ...request, status: 'error' });
        return;
      }
      url = URL.createObjectURL(pdf);
      setResult({ ...request, status: 'ready', url });
    }).catch((reason: unknown) => {
      if (controller.signal.aborted) return;
      const status = reason instanceof ApiError && reason.status === 404 ? 'missing' : 'error';
      setResult({ ...request, status });
    });
    return () => {
      controller.abort();
      if (url) URL.revokeObjectURL(url);
    };
  }, [dataset, taskNumber, attempt]);
  if (taskNumber === undefined) return null;
  const current = result?.taskNumber === taskNumber && result.dataset === dataset && result.attempt === attempt ? result : null;
  const url = current?.status === 'ready' ? current.url : undefined;
  const title = `Certificado de servicio · ${taskNumber}`;
  return <Modal open title={title} onCancel={onClose} width={1000} className="service-certificate-dialog" footer={[
    <Button key="close" onClick={onClose}>Cerrar</Button>,
    url && <Button key="open" href={url} target="_blank" rel="noopener noreferrer" icon={<ExternalLink size={16} />}>Abrir PDF</Button>,
    url && <Button key="download" type="primary" href={url} download={`${title}.pdf`} icon={<Download size={16} />}>Descargar PDF</Button>,
  ]}>
    {url ? <iframe className="service-certificate-pdf" src={url} title={title} /> : (
      <div role="status">
        {current?.status === 'missing' ? (
          <EmptyState title="Certificado no disponible" description="Aún no hay un PDF cargado para esta tarea." />
        ) : current?.status === 'error' ? (
          <EmptyState
            title="No se pudo consultar el certificado"
            action={<Button size="small" onClick={() => setAttempt((value) => value + 1)}>Reintentar</Button>}
          />
        ) : <p className="service-certificate-loading">Preparando PDF…</p>}
      </div>
    )}
  </Modal>;
}
