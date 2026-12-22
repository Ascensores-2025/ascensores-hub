export type PeriodSelection = string | string[];

const longPeriodFormatter = new Intl.DateTimeFormat('es-PE', {
  month: 'long',
  year: 'numeric',
  timeZone: 'UTC',
});

// Accept the single-month values retained by existing view state.
export function selectedPeriods(value: PeriodSelection): string[] {
  return [...new Set(Array.isArray(value) ? value : value ? [value] : [])].sort();
}

export function matchesPeriod(date: string, selection: PeriodSelection): boolean {
  const periods = selectedPeriods(selection);
  return !periods.length || periods.includes(date.slice(0, 7));
}

export function periodLabel(selection: PeriodSelection, format: 'short' | 'long' = 'short'): string {
  const periods = selectedPeriods(selection);
  return periods.length
    ? periods.map((period) => format === 'long'
      ? longPeriodFormatter.format(new Date(`${period}-01T00:00:00Z`))
      : period.split('-').reverse().join('/')).join(', ')
    : 'Todo el historial';
}
