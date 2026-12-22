import * as XLSX from 'xlsx';
import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import { notify } from '../../components/feedback/notifications';
import type { MantenimientoPreventivo } from '../../types/modelosDominio';
import type { PreventiveRecord } from '../../api/portalRepository';
import { formatDate, formatDateTime } from '../../utils/dateUtils';

export const maintenanceReportRows = (rows: MantenimientoPreventivo[]) =>
  rows.map((row) => ({
    'N°': row.id,
    Inicio: formatDateTime(row.fecha),
    Finalizado: row.fechaFin
      ? formatDateTime(row.fechaFin)
      : row.estado === 'Completado'
        ? 'Por registrar'
        : 'No finalizado',
    Servicio: row.servicio ?? 'Ascensores',
    Locación: row.locacion,
    Máquina: row.codigoMaquina ?? row.idMaquina,
    Ubicación: row.ubicacionMaquina ?? 'Por registrar',
    Estado: row.estado,
    Técnico: row.tecnico,
    Supervisor: row.supervisor ?? 'Por registrar',
  }));
const preventiveRows = (rows: PreventiveRecord[]) => rows.map((row) => ({
  'N°': row.numero_registro,
  Cliente: row.cliente,
  Locación: row.local,
  Máquina: row.maquina,
  Unidad: row.unidad,
  Servicio: row.servicio ?? row.tipo_mantenimiento,
  Estado: row.estado ?? 'Sin estado',
  Técnico: row.tecnico ?? '—',
  Supervisor: row.supervisor ?? '—',
  'Fecha programada inicio': row.fecha_prog_inicio ? formatDateTime(row.fecha_prog_inicio) : '—',
  'Fecha programada fin': row.fecha_prog_fin ? formatDateTime(row.fecha_prog_fin) : '—',
  'Fecha de emisión': row.fecha_emision ? formatDateTime(row.fecha_emision) : '—',
  Llegada: row.fecha_llegada ? formatDateTime(row.fecha_llegada) : '—',
  Salida: row.fecha_salida ? formatDateTime(row.fecha_salida) : '—',
  'Fecha de período': formatDateTime(row.fecha_periodo),
  'Origen fecha de período': row.origen_fecha_periodo,
}));
export function exportMaintenancesToExcel(rows: MantenimientoPreventivo[] | PreventiveRecord[]) {
  if (!rows.length) return;
  const sheet = XLSX.utils.json_to_sheet('numero_registro' in rows[0]! ? preventiveRows(rows as PreventiveRecord[]) : maintenanceReportRows(rows as MantenimientoPreventivo[]));
  sheet['!cols'] = [16, 24, 24, 18, 36, 18, 22, 18, 24, 24].map((wch) => ({ wch }));
  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, sheet, 'Mantenimiento preventivo');
  XLSX.writeFile(workbook, 'mantenimientos-preventivos.xlsx');
  notify.success('Descarga iniciada', 'mantenimientos-preventivos.xlsx');
}
export function exportMaintenancesToPdf(rows: MantenimientoPreventivo[] | PreventiveRecord[]) {
  if (!rows.length) return;
  const pdf = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
  pdf.setFontSize(15);
  pdf.text('Plan de mantenimiento preventivo', 14, 15);
  pdf.setFontSize(9);
  pdf.text(
    `${rows.length} mantenimientos · generado ${formatDate(new Date().toISOString())}`,
    14,
    21,
  );
  const data = 'numero_registro' in rows[0]! ? preventiveRows(rows as PreventiveRecord[]) : maintenanceReportRows(rows as MantenimientoPreventivo[]);
  autoTable(pdf, {
    startY: 26,
    head: [Object.keys(data[0]!)],
    body: data.map(Object.values),
    styles: { fontSize: 8, cellPadding: 2, overflow: 'linebreak' },
    headStyles: { fillColor: [22, 84, 154] },
    alternateRowStyles: { fillColor: [243, 248, 255] },
  });
  pdf.save('mantenimientos-preventivos.pdf');
  notify.success('Descarga iniciada', 'mantenimientos-preventivos.pdf');
}
