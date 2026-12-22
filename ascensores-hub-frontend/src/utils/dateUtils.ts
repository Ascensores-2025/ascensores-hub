const dateFormatter = new Intl.DateTimeFormat('es-PE', {
  day: '2-digit',
  month: '2-digit',
  year: 'numeric',
  timeZone: 'America/Lima',
});
export function formatDate(value: string): string {
  if (!value) return '—';
  const date = new Date(value.length === 10 ? `${value}T12:00:00-05:00` : value);
  return Number.isNaN(date.getTime()) ? '—' : dateFormatter.format(date);
}

const timeFormatter = new Intl.DateTimeFormat('es-PE', {
  hour: '2-digit',
  minute: '2-digit',
  second: '2-digit',
  hourCycle: 'h23',
  timeZone: 'America/Lima',
});
export function formatDateTime(value: string): string {
  if (!value) return '—';
  // A date-only record has no known time; do not invent midnight or noon.
  if (value.length === 10) return `${formatDate(value)} · Hora por registrar`;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? '—' : `${formatDate(value)} ${timeFormatter.format(date)}`;
}
