import type { CorrectiveRequestWork } from '../../api/correctiveContracts';

interface MonthlyCompletion {
  total: number;
  states: Map<string, number>;
}

export function requestCompletionHistory(
  work: CorrectiveRequestWork[],
  periods: string[],
  lastMonth: string,
) {
  const byMonth = new Map<string, MonthlyCompletion>();
  for (const item of work) {
    const month = item.periodo_finalizacion;
    if (!month) continue;
    const entry = byMonth.get(month) ?? { total: 0, states: new Map<string, number>() };
    const status = item.estado ?? '';
    entry.total += 1;
    entry.states.set(status, (entry.states.get(status) ?? 0) + 1);
    byMonth.set(month, entry);
  }

  const [year, month] = lastMonth.split('-').map(Number);
  const lastIndex = year! * 12 + month! - 1;
  const selectedMonths = new Set(periods);
  const timeline = Array.from({ length: 12 }, (_, offset) => {
    const index = lastIndex - 11 + offset;
    const period = `${Math.floor(index / 12)}-${String(index % 12 + 1).padStart(2, '0')}`;
    return {
      period,
      completion: byMonth.get(period),
      selected: selectedMonths.has(period),
    };
  });
  const accumulated = [...byMonth].reduce(
    (total, [period, entry]) => period <= lastMonth ? total + entry.total : total,
    0,
  );
  const earlier = [...byMonth].reduce(
    (total, [period, entry]) => period < timeline[0]!.period ? total + entry.total : total,
    0,
  );
  return { timeline, accumulated, earlier };
}
