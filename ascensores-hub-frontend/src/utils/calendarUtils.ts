export interface FechaCalendario {
  anio: number;
  mes: number;
  dia: number;
}
export function getLimaDateParts(now = new Date()): FechaCalendario {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Lima',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(now);
  const value = (type: Intl.DateTimeFormatPartTypes) =>
    Number(parts.find((part) => part.type === type)?.value);
  return { anio: value('year'), mes: value('month'), dia: value('day') };
}
export function getDayWindowStart(day: number, visibleCount: number, totalDays: number): number {
  const count = Math.max(1, Math.min(visibleCount, totalDays));
  return Math.max(1, Math.min(day - Math.floor(count / 2), totalDays - count + 1));
}
