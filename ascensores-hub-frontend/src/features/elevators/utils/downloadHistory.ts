import { notify } from '../../../components/feedback/notifications';

const csvCell = (value: unknown) => {
  let text = String(value ?? '');
  if (/^[\s]*[=+@-]/.test(text)) text = `'${text}`;
  return `"${text.replace(/"/g, '""')}"`;
};
export function downloadHistory(rows: Record<string, unknown>[], filename: string) {
  if (!rows.length) return;
  const headers = Object.keys(rows[0]);
  const content =
    '\uFEFF' +
    [
      headers.map(csvCell).join(','),
      ...rows.map((row) => headers.map((key) => csvCell(row[key])).join(',')),
    ].join('\r\n');
  const url = URL.createObjectURL(new Blob([content], { type: 'text/csv;charset=utf-8;' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.click();
  notify.success('Descarga iniciada', filename);
  URL.revokeObjectURL(url);
}
