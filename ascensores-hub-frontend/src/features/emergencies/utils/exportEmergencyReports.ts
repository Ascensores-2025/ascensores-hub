import * as XLSX from 'xlsx';
import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import { notify } from '../../../components/feedback/notifications';
import type { Llamada } from '../../../types/modelosDominio';
import { formatDate } from '../../../utils/dateUtils';
import { emergencyStatus } from '../../../utils/emergencyStatus';

const reportRows = (rows: Llamada[]) =>
  rows.map((row) => ({
    Ticket: row.ticket === undefined ? row.id : row.ticket ?? '',
    Fecha: formatDate(row.fecha),
    Hora: row.fecha.slice(11, 16),
    Máquina: row.codigoMaquina ?? row.idMaquina,
    Ubicación: row.ubicacionMaquina ?? row.locacion,
    Reclamo: row.reclamo ?? 'Sin registrar',
    'Estado de llamada': emergencyStatus(row),
    'Observación técnica': row.observacion,
    // Mecánico de emergencia de la llamada.
    Mecánico: row.mecanicoEmergencia ?? 'Sin registrar',
    // Tipo de reclamo final de la llamada.
    'Tipo de reclamo': row.tipoReclamoFinal ?? 'Sin registrar',
  }));

export function exportEmergenciesToExcel(rows: Llamada[]) {
  if (!rows.length) return;
  const sheet = XLSX.utils.json_to_sheet(reportRows(rows));
  sheet['!cols'] = [22, 14, 8, 15, 24, 60, 16, 72, 26, 23].map((wch) => ({ wch }));
  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, sheet, 'Llamadas de emergencia');
  XLSX.writeFile(workbook, 'llamadas-emergencia.xlsx');
  notify.success('Descarga iniciada', 'llamadas-emergencia.xlsx');
}

export function exportEmergenciesToPdf(rows: Llamada[]) {
  if (!rows.length) return;
  const pdf = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
  pdf.setFontSize(15);
  pdf.text('Detalle de llamadas de emergencia', 14, 15);
  pdf.setFontSize(9);
  pdf.text(`${rows.length} llamadas · generado ${formatDate(new Date().toISOString())}`, 14, 21);
  autoTable(pdf, {
    startY: 26,
    head: [
      [
        'N° de llamada',
        'Fecha / hora',
        'Máquina / ubicación',
        'Reclamo',
        'Estado de llamada',
        'Observación técnica',
        'Mecánico', // Mecánico de emergencia.
        'Tipo de reclamo', // Tipo de reclamo final.
      ],
    ],
    body: rows.map((row) => [
      row.ticket === undefined ? row.id : row.ticket ?? '',
      `${formatDate(row.fecha)} ${row.fecha.slice(11, 16)}`,
      `${row.codigoMaquina ?? row.idMaquina} · ${row.ubicacionMaquina ?? row.locacion}`,
      row.reclamo ?? 'Sin registrar',
      emergencyStatus(row),
      row.observacion,
      row.mecanicoEmergencia ?? 'Sin registrar',
      row.tipoReclamoFinal ?? 'Sin registrar',
    ]),
    styles: { fontSize: 7, cellPadding: 2, overflow: 'linebreak' },
    headStyles: { fillColor: [22, 84, 154] },
    alternateRowStyles: { fillColor: [243, 248, 255] },
    columnStyles: {
      0: { cellWidth: 20 },
      1: { cellWidth: 25 },
      2: { cellWidth: 29 },
      3: { cellWidth: 45 },
      4: { cellWidth: 19 },
      5: { cellWidth: 'auto' },
      6: { cellWidth: 27 },
      7: { cellWidth: 20 },
    },
  });
  pdf.save('llamadas-emergencia.pdf');
  notify.success('Descarga iniciada', 'llamadas-emergencia.pdf');
}
