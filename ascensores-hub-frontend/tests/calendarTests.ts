import test from 'node:test';
import assert from 'node:assert/strict';
import { getDayWindowStart, getLimaDateParts } from '../src/utils/calendarUtils.ts';
test('la fecha actual usa Lima incluso alrededor de medianoche UTC', () => {
  assert.deepEqual(getLimaDateParts(new Date('2026-10-17T03:30:00Z')), {
    anio: 2026,
    mes: 10,
    dia: 16,
  });
  assert.deepEqual(getLimaDateParts(new Date('2027-01-01T04:30:00Z')), {
    anio: 2026,
    mes: 12,
    dia: 31,
  });
  assert.deepEqual(getLimaDateParts(new Date('2027-01-01T05:01:00Z')), {
    anio: 2027,
    mes: 1,
    dia: 1,
  });
});
test('la ventana responsive mantiene el día seleccionado visible sin salir del mes', () => {
  for (const length of [28, 29, 30, 31])
    for (const count of [1, 3, 7, 14, 31])
      for (let day = 1; day <= length; day++) {
        const start = getDayWindowStart(day, count, length);
        const actual = Math.min(count, length);
        assert.ok(start >= 1);
        assert.ok(start + actual - 1 <= length);
        assert.ok(day >= start && day < start + actual);
      }
});
