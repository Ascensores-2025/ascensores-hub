import { preventiveParams, requestPortalResponse, type PreventiveQuery } from './portalRepository';
import { notify } from '../components/feedback/notifications';

export type ActivityDataset = 'preventivos' | 'correctivos' | 'emergencias';
type Dataset = ActivityDataset | 'maquinas';
type ExportFormat = 'csv' | 'xlsx' | 'pdf';

function recordId(value: string | number) {
  if (!/^\d+$/.test(String(value)) || !Number.isSafeInteger(Number(value)) || Number(value) <= 0) {
    throw new Error('Registro de descarga inválido.');
  }
  return Number(value);
}

export function selectionDownloadRequest(dataset: Dataset, ids: (number | string)[], format: ExportFormat) {
  return [`/exports/${dataset}?formato=${format}`, {
    method: 'POST', body: JSON.stringify({ ids: ids.map(recordId) }),
  }] as const;
}

export function certificatePath(dataset: ActivityDataset, taskNumber: string | number) {
  if ((typeof taskNumber === 'number' && !Number.isSafeInteger(taskNumber)) || !/^[1-9]\d*$/.test(String(taskNumber))) {
    throw new Error('Número de tarea inválido.');
  }
  return `/exports/${dataset}/tareas/${taskNumber}/certificate`;
}

async function saveResponse(path: string, filename: string, options?: RequestInit) {
  const response = await requestPortalResponse(path, options);
  const url = URL.createObjectURL(await response.blob());
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  try { link.click(); }
  finally { window.setTimeout(() => URL.revokeObjectURL(url), 1000); }
}

export async function downloadSelection(dataset: Dataset, ids: (number | string)[], format: ExportFormat, filename: string = dataset) {
  const [path, options] = selectionDownloadRequest(dataset, ids, format);
  await saveResponse(path, `${filename}.${format}`, options);
}

export function downloadPreventiveReport(query: PreventiveQuery, format: 'xlsx' | 'pdf') {
  const params = new URLSearchParams(preventiveParams(query));
  params.set('formato', format);
  return saveResponse(`/exports/preventivos/report?${params}`, `mantenimientos-preventivos.${format}`);
}

export async function downloadMachineHistory(machineId: string, types: string[]) {
  const id = recordId(machineId);
  const params = new URLSearchParams();
  for (const type of types) params.append('tipos', type);
  await saveResponse(`/exports/machines/${id}/history?${params}`, `historial-${id}.csv`);
}

export async function loadCertificate(dataset: ActivityDataset, taskNumber: string | number, signal: AbortSignal) {
  const response = await requestPortalResponse(certificatePath(dataset, taskNumber), { signal });
  return response.blob();
}

export function reportDownloadError(error: unknown) {
  const message = error instanceof Error ? error.message : undefined;
  notify.error('No se pudo obtener el archivo', message);
}
