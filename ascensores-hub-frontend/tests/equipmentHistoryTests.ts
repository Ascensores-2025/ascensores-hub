import test from 'node:test';
import assert from 'node:assert/strict';
import {
  equipmentHistory,
  equipmentAge,
} from '../src/features/elevators/utils/equipmentHistory.ts';
import {
  maquinas,
  llamadas,
  mantenimientosPreventivos,
  mantenimientosCorrectivos,
} from '../src/mocks/datosSimulados.ts';

test('historial reúne los tres servicios y conserva el ámbito del ascensor y cliente', () => {
  const equipo = maquinas[0]!;
  const history = equipmentHistory(
    equipo,
    llamadas,
    mantenimientosPreventivos,
    mantenimientosCorrectivos,
  );
  assert.deepEqual(
    new Set(history.map((row) => row.tipo)),
    new Set(['Emergencia', 'Preventivo', 'Correctivo']),
  );
  const expected = [llamadas, mantenimientosPreventivos, mantenimientosCorrectivos]
    .flat()
    .filter((row) => row.idMaquina === equipo.id && row.idCliente === equipo.idCliente).length;
  assert.equal(history.length, expected);
  assert.ok(history.every((row, index) => !index || history[index - 1]!.fecha >= row.fecha));
  const alien = {
    ...mantenimientosCorrectivos.find((row) => row.idMaquina === equipo.id)!,
    id: 'ajeno',
    idCliente: 'otro-cliente',
  };
  assert.equal(equipmentHistory(equipo, [], [], [alien]).length, 0);
});

test('historial evita colisiones de IDs entre preventivo y correctivo', () => {
  const equipo = maquinas[0]!;
  const preventivo = {
    ...mantenimientosPreventivos.find((row) => row.idMaquina === equipo.id)!,
    id: 'compartido',
  };
  const correctivo = {
    ...mantenimientosCorrectivos.find((row) => row.idMaquina === equipo.id)!,
    id: 'compartido',
  };
  const history = equipmentHistory(equipo, [], [preventivo], [correctivo]);
  assert.equal(history.length, 2);
  assert.equal(new Set(history.map((row) => row.key)).size, 2);
  assert.equal(
    history.filter((row) => row.tipo === 'Correctivo')[0]!.detalle,
    correctivo.descripcion,
  );
});

test('historial muestra estados y fechas del contrato nuevo sin traducirlos', () => {
  const equipo = { ...maquinas[0]!, id: '42', idCliente: '7' };
  const record = {
    id_mantenimiento: 888,
    numero_registro: 7788,
    nro_tarea: 7788,
    maquina_pk: 42,
    cliente_id: 7,
    fecha_periodo: '2026-11-12T10:00:00-05:00',
    estado: 'Regularizar firma',
    servicio: 'Inspección',
    tipo_mantenimiento: 'Preventivo',
    tecnico: null,
    supervisor: null,
  } as const;
  const history = equipmentHistory(equipo, [], [record], []);
  assert.equal(history.length, 1);
  assert.equal(history[0]!.id, '7788');
  assert.equal(history[0]!.estado, 'Regularizar firma');
  assert.equal(history[0]!.fecha, record.fecha_periodo);
});

test('antigüedad usa la diferencia entre años de instalación y actual', () => {
  assert.equal(equipmentAge('2020-10-22', '2026-10-21'), '6 años');
  assert.equal(equipmentAge(undefined, '2026-11-16', 12.5, 2014), '12 años');
  assert.equal(equipmentAge(undefined, '2026-11-16', undefined, 2027), 'Pendiente de instalación');
  assert.equal(equipmentAge(undefined, '2026-11-16'), 'No registrado');
});
