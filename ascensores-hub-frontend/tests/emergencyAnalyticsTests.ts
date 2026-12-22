import test from 'node:test';
import assert from 'node:assert/strict';
import { llamadas, clientes } from '../src/mocks/datosSimulados.ts';
import {
  countBy,
  concurrentMachines,
  dailyCounts,
  emergencyKpis,
  filterEmergencies,
  monthlyComparison,
  monthlySeries,
  pendingOverviewFilters,
  yearlyCounts,
  type FiltrosLlamadas,
} from '../src/features/emergencies/utils/emergencyAnalytics.ts';
const base: FiltrosLlamadas = {
  anio: 2026,
  mes: 10,
  dia: null,
  idCliente: '',
  locacion: '',
  idMaquina: '',
  estadoOperativo: '',
  tipo: '',
  grupo: '',
  subgrupo: '',
  elementoUtilizado: '',
  busqueda: '',
};

test('el acceso desde Resumen filtra pendientes del cliente, sede y período elegidos', () => {
  const linked = pendingOverviewFilters({
    estado: 'Pendiente', idCliente: '1552', locaciones: ['22'], periodo: '2026-11',
  }, 2026, 12);
  const pending = {
    ...llamadas[0]!, id: 'pending', idCliente: '1552', idLocal: '22',
    fecha: '2026-11-16', estadoCatalogo: 'Pendiente',
  };
  const rows = [
    pending,
    { ...pending, id: 'resolved', estadoCatalogo: 'Operativo' },
    { ...pending, id: 'different-client', idCliente: '23' },
    { ...pending, id: 'different-site', idLocal: '11' },
    { ...pending, id: 'different-month', fecha: '2026-12-16' },
  ];
  assert.ok(linked);
  assert.deepEqual(filterEmergencies(rows, { ...base, ...linked }), [pending]);
  assert.equal(pendingOverviewFilters(null, 2026, 12), null);
});

test('sin selección de meses incluye los doce meses y conserva el total del año', () => {
  const records = filterEmergencies(llamadas, { ...base, anio: [2026], mes: [] });
  const data = monthlySeries(records, [2026]);
  assert.equal(data.length, 12);
  assert.deepEqual(
    data.map((point) => point.month),
    ['Ene', 'Feb', 'Mar', 'Abr', 'May', 'Jun', 'Jul', 'Ago', 'Sep', 'Oct', 'Nov', 'Dic'],
  );
  assert.equal(
    data.reduce((sum, point) => sum + point[2026]!, 0),
    records.length,
  );
  assert.equal(data[11]![2026], 0);
});

test('totales anuales respetan el período filtrado y no crean años sin datos', () => {
  const records = filterEmergencies(llamadas, { ...base, anio: [], mes: [], dia: [7] });
  const annual = yearlyCounts(records);
  assert.deepEqual(
    annual.map((point) => point.day),
    [...new Set(records.map((row) => Number(row.fecha.slice(0, 4))))].sort(),
  );
  assert.deepEqual(
    yearlyCounts(llamadas).map((point) => point.day),
    [2025, 2026],
  );
  assert.equal(
    annual.reduce((sum, point) => sum + point.count, 0),
    records.length,
  );
  for (const point of annual)
    assert.equal(
      point.count,
      records.filter((row) => row.fecha.startsWith(String(point.day))).length,
    );
  assert.deepEqual(
    yearlyCounts(filterEmergencies(llamadas, { ...base, anio: [2026], mes: [] })).map(
      (point) => point.day,
    ),
    [2026],
  );
  assert.deepEqual(yearlyCounts([]), []);
});

test('cada sede tiene siete llamadas el 7 de octubre; contexto mensual conserva los otros días', () => {
  for (const client of clientes)
    for (const location of client.locaciones) {
      const filters = { ...base, idCliente: client.id, locacion: location, dia: 7 };
      const selected = filterEmergencies(llamadas, filters);
      assert.equal(selected.length, 7);
      assert.ok(
        selected.every(
          (record) =>
            record.idCliente === client.id &&
            record.locacion === location &&
            record.fecha.startsWith('2026-10-07'),
        ),
      );
      const month = filterEmergencies(llamadas, filters, { ignoreDay: true });
      assert.ok(month.length > selected.length);
      assert.ok(month.every((record) => record.fecha.startsWith('2026-10')));
      const chart = dailyCounts(month, 2026, 10);
      assert.equal(chart.length, 31);
      assert.equal(chart[6]!.count, 7);
      assert.equal(
        chart.reduce((sum, item) => sum + item.count, 0),
        month.length,
      );
      assert.ok(chart.slice(15).every((item) => item.count === 0));
    }
});

test('filtros no mezclan clientes y conservan el ámbito al ignorar el período', () => {
  const clientId = clientes[0]!.id;
  const scope = filterEmergencies(
    llamadas,
    { ...base, idCliente: clientId, dia: 7 },
    { ignorePeriod: true },
  );
  assert.ok(scope.some((record) => record.fecha.startsWith('2025-')));
  assert.ok(scope.every((record) => record.idCliente === clientId));
  const sample = scope[0]!;
  const selection = filterEmergencies(
    llamadas,
    {
      ...base,
      idCliente: clientId,
      idMaquina: sample.idMaquina,
      estadoOperativo: sample.estadoOperativo,
      tipo: sample.tipo,
      grupo: sample.grupo,
      subgrupo: sample.subgrupo,
      elementoUtilizado: sample.elementoUtilizado,
    },
    { ignorePeriod: true },
  );
  assert.ok(selection.length > 0);
  assert.ok(
    selection.every(
      (record) =>
        record.idMaquina === sample.idMaquina &&
        record.tipo === sample.tipo &&
        record.grupo === sample.grupo &&
        record.subgrupo === sample.subgrupo &&
        record.elementoUtilizado === sample.elementoUtilizado &&
        record.estadoOperativo === sample.estadoOperativo,
    ),
  );
  assert.equal(filterEmergencies(llamadas, { ...base, idCliente: 'desconocido' }).length, 0);
  assert.equal(
    filterEmergencies(llamadas, {
      ...base,
      idCliente: clientId,
      locacion: 'Sede ajena',
    }).length,
    0,
  );
  assert.ok(
    filterEmergencies(llamadas, { ...base, busqueda: 'nivelacion' }).every(
      (record) => record.subgrupo === 'Nivelación',
    ),
  );
});

test('agrupaciones particionan llamadas y comparación anual usa exclusivamente registros reales', () => {
  const records = filterEmergencies(
    llamadas,
    { ...base, idCliente: clientes[0]!.id },
    { ignorePeriod: true },
  );
  for (const key of ['tipo', 'grupo', 'subgrupo', 'elementoUtilizado', 'idMaquina'] as const) {
    const counts = countBy(records, key);
    assert.equal(
      counts.reduce((sum, item) => sum + item.value, 0),
      records.length,
    );
    assert.ok(counts.every((item, i) => i === 0 || counts[i - 1]!.value >= item.value));
    for (const item of counts)
      assert.equal(item.value, records.filter((record) => record[key] === item.name).length);
  }
  const monthly = monthlyComparison(records, 2026);
  assert.equal(monthly.length, 12);
  assert.ok(new Set(monthly.slice(0, 9).map((item) => item.current)).size > 1);
  assert.ok(new Set(monthly.map((item) => item.previous)).size > 1);
  assert.ok(monthly.slice(0, 9).some((item) => item.current !== item.previous));
  for (const [index, item] of monthly.entries()) {
    const month = String(index + 1).padStart(2, '0');
    assert.equal(
      item.current,
      records.filter((record) => record.fecha.startsWith(`2026-${month}`)).length,
    );
    assert.equal(
      item.previous,
      records.filter((record) => record.fecha.startsWith(`2025-${month}`)).length,
    );
  }
  assert.ok(monthly.slice(11).every((item) => item.current === 0 && item.previous > 0));
  assert.ok(
    monthlyComparison(
      records.filter((record) => record.fecha.startsWith('2026')),
      2026,
    ).every((item) => item.previous === 0),
  );
});

test('KPIs distinguen atención de ticket y estado de equipos sin contar equipos repetidos', () => {
  const records = filterEmergencies(llamadas, base);
  const kpis = emergencyKpis(records);
  assert.equal(kpis.received, records.length);
  assert.equal(kpis.attended + kpis.open, kpis.received);
  assert.equal(kpis.attended, records.filter((record) => record.estado !== 'Pendiente').length);
  assert.equal(kpis.open, records.filter((record) => record.estado === 'Pendiente').length);
  assert.equal(kpis.affected, 24);
  assert.equal(kpis.inoperative, 9);
  const sample = records.find((record) => record.estadoOperativo === 'Parado')!;
  assert.equal(
    emergencyKpis([sample, { ...sample, id: 'another', estado: 'Resuelta' }]).inoperative,
    1,
  );
  assert.deepEqual(emergencyKpis([]), {
    received: 0,
    attended: 0,
    affected: 0,
    inoperative: 0,
    open: 0,
  });
  assert.equal(dailyCounts([], 2024, 2).length, 29);
});

test('estado de emergencia prioriza pendiente y permite filtrar las llamadas atendidas', () => {
  const sample = llamadas[0]!;
  const pending = {
    ...sample,
    id: 'pending',
    estado: 'Pendiente' as const,
    estadoOperativo: 'Operativo' as const,
  };
  const attended = {
    ...sample,
    id: 'attended',
    estado: 'En atención' as const,
    estadoOperativo: 'Operativo' as const,
  };
  const filters = { ...base, anio: [], mes: [], estadoOperativo: ['Pendiente'] };
  assert.deepEqual(filterEmergencies([pending, attended], filters), [pending]);
  assert.deepEqual(
    filterEmergencies([pending, attended], { ...filters, estadoOperativo: ['Operativo'] }),
    [attended],
  );
  assert.equal(emergencyKpis([pending, attended]).open, 1);
  assert.equal(emergencyKpis([pending, attended]).attended, 1);
});

test('fixtures son deterministas, únicos y no contienen llamadas posteriores al corte Lima', () => {
  assert.ok(llamadas.length > 500 && llamadas.length < 2500);
  assert.equal(new Set(llamadas.map((record) => record.id)).size, llamadas.length);
  assert.ok(
    llamadas.every((record) => /^\d{6}$/.test(record.id)),
    'los números de servicio de emergencias son numéricos y conservan seis dígitos',
  );
  assert.ok(
    llamadas.every(
      (record) =>
        record.fecha.endsWith('-05:00') &&
        Date.parse(record.fecha) <= Date.parse('2026-11-07T23:59:59-05:00'),
    ),
  );
  for (const year of [2025, 2026])
    for (let month = 1; month <= (year === 2026 ? 10 : 12); month += 1) {
      assert.equal(
        new Set(
          llamadas
            .filter((record) =>
              record.fecha.startsWith(`${year}-${String(month).padStart(2, '0')}`),
            )
            .map((record) => record.locacion),
        ).size,
        6,
      );
    }
});

test('concurrencia excluye llamadas aisladas y ordena las máquinas repetidas', () => {
  const sample = llamadas[0]!;
  const records = ['A', 'B', 'C', 'D', 'B', 'C', 'C', 'D', 'D', 'D'].map((equipmentId, i) => ({
    ...sample,
    id: `repeat-${i}`,
    idMaquina: equipmentId,
  }));
  assert.deepEqual(concurrentMachines(records), [
    { name: 'D', value: 4 },
    { name: 'C', value: 3 },
    { name: 'B', value: 2 },
  ]);
  assert.deepEqual(concurrentMachines(records.slice(0, 4)), []);
  assert.deepEqual(concurrentMachines([]), []);
});

test('selección múltiple combina valores por filtro sin duplicar llamadas', () => {
  const filters: FiltrosLlamadas = {
    ...base,
    anio: [2025, 2026],
    mes: [1, 10],
    dia: [1, 7],
    locacion: clientes[0]!.locaciones.slice(0, 2),
    idMaquina: ['ASC-001', 'ASC-002', 'ASC-003'],
    estadoOperativo: ['Operativo', 'Provisional'],
    tipo: ['Otros', 'Atrapamiento'],
    grupo: ['Otros', 'Cabina'],
    subgrupo: ['Sensor', 'Nivelación'],
    elementoUtilizado: ['Sin registro', 'Sistema de cabina'],
  };
  const expected = llamadas.filter(
    (row) =>
      [2025, 2026].includes(Number(row.fecha.slice(0, 4))) &&
      [1, 10].includes(Number(row.fecha.slice(5, 7))) &&
      [1, 7].includes(Number(row.fecha.slice(8, 10))) &&
      clientes[0]!.locaciones.slice(0, 2).includes(row.locacion) &&
      ['ASC-001', 'ASC-002', 'ASC-003'].includes(row.idMaquina) &&
      row.estado !== 'Pendiente' &&
      ['Operativo', 'Provisional'].includes(row.estadoOperativo) &&
      ['Otros', 'Atrapamiento'].includes(row.tipo) &&
      ['Otros', 'Cabina'].includes(row.grupo) &&
      ['Sensor', 'Nivelación'].includes(row.subgrupo) &&
      ['Sin registro', 'Sistema de cabina'].includes(row.elementoUtilizado),
  );
  const actual = filterEmergencies(llamadas, filters);
  assert.ok(expected.length > 0);
  assert.deepEqual(actual, expected);
  assert.equal(new Set(actual.map((row) => row.id)).size, actual.length);
  const all: FiltrosLlamadas = {
    ...base,
    anio: [],
    mes: [],
    dia: [],
    locacion: [],
    idMaquina: [],
    estadoOperativo: [],
    tipo: [],
    grupo: [],
    subgrupo: [],
    elementoUtilizado: [],
  };
  assert.equal(filterEmergencies(llamadas, all).length, llamadas.length);
  assert.ok(
    filterEmergencies(llamadas, { ...all, idCliente: clientes[0]!.id }).every(
      (row) => row.idCliente === clientes[0]!.id,
    ),
  );
});

test('agregaciones múltiples conservan totales y fechas reales en meses de distinta longitud', () => {
  const records = filterEmergencies(llamadas, { ...base, anio: [2025, 2026], mes: [2, 10] });
  const days = dailyCounts(records, [2025, 2026], [2, 10]);
  assert.equal(days.length, 31);
  assert.equal(
    days.reduce((sum, point) => sum + point.count, 0),
    records.length,
  );
  assert.equal(dailyCounts([], [2024, 2025], [2]).length, 29);
  assert.equal(dailyCounts([], [2025, 2026], [2]).length, 28);
  const series = monthlySeries(llamadas, [2025, 2026], [2, 10], [1, 7]);
  for (const year of [2025, 2026]) {
    const expected = records.filter(
      (row) =>
        Number(row.fecha.slice(0, 4)) === year && [1, 7].includes(Number(row.fecha.slice(8, 10))),
    );
    assert.equal(
      series.reduce((sum, point) => sum + point[year]!, 0),
      expected.length,
    );
  }
  assert.ok(
    series
      .filter((_, index) => ![1, 9].includes(index))
      .every((point) => point[2025] === 0 && point[2026] === 0),
  );
});
