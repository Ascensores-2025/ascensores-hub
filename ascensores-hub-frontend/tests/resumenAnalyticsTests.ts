import test from 'node:test';
import assert from 'node:assert/strict';
import {
  maquinas,
  llamadas,
  mantenimientosPreventivos,
  mantenimientosCorrectivos,
} from '../src/mocks/datosSimulados.ts';
import { calcularResumen } from '../src/features/catalog/resumenAnalytics.ts';
import { machineStatus } from '../src/features/elevators/utils/machineStatus.ts';
import type { Maquina, Sesion } from '../src/types/modelosDominio.ts';

const datos = {
  maquinas,
  llamadas,
  preventivos: mantenimientosPreventivos,
  correctivos: mantenimientosCorrectivos,
};
const administrador: Sesion = {
  nombre: 'Demo',
  nombreUsuario: 'demo',
  rol: 'Administrador',
  idCliente: '',
};
const filtros = { idCliente: '', locaciones: [], periodo: '2026-10' };

test('resumen contabiliza los estados mostrados en la lista de atención', () => {
  const estados = ['OPERATIVO', 'INOPERATIVO', 'PARADO', 'PROVISIONAL', null];
  const equipos = estados.map((estado, indice) => ({
    ...maquinas[indice]!,
    estado: machineStatus(estado) as Maquina['estado'],
  }));
  const resumen = calcularResumen(
    { ...datos, maquinas: equipos },
    administrador,
    filtros,
    '2026-10-20',
  );
  assert.deepEqual(resumen.distribucion, [
    { estado: 'Operativo', cantidad: 1 },
    { estado: 'Parado', cantidad: 2 },
    { estado: 'Provisional', cantidad: 1 },
    { estado: 'Sin registrar', cantidad: 1 },
  ]);
  assert.deepEqual(
    resumen.prioridades.slice(0, 2).map((equipo) => equipo.estadoResumen),
    ['Parado', 'Parado'],
  );
  assert.equal(resumen.prioridades.length, 4);
});

test('resumen conserva relaciones y no mezcla cliente, sede ni estados de llamada y máquina', () => {
  const cliente: Sesion = { ...administrador, rol: 'Cliente', idCliente: 'cli-01' };
  const resultado = calcularResumen(
    datos,
    cliente,
    { ...filtros, idCliente: 'cli-02' },
    '2026-10-20',
  );
  assert.equal(resultado.maquinas.length, 24);
  for (const registros of [
    resultado.maquinas,
    resultado.llamadas,
    resultado.preventivos,
    resultado.correctivos,
  ]) {
    assert.ok(registros.every((fila) => fila.idCliente === cliente.idCliente));
  }
  const sede = resultado.maquinas[0]!.locacion;
  const acotado = calcularResumen(
    datos,
    administrador,
    { ...filtros, idCliente: cliente.idCliente, locaciones: [sede] },
    '2026-10-20',
  );
  assert.equal(acotado.maquinas.length, 4);
  assert.ok(acotado.llamadas.every((fila) => fila.locacion === sede));
  assert.equal(
    acotado.llamadasAbiertas,
    acotado.llamadas.filter((fila) => fila.estado === 'Pendiente').length,
  );
  assert.equal(
    acotado.distribucion.reduce((total, fila) => total + fila.cantidad, 0),
    acotado.maquinas.length,
  );
});

test('período filtra actividad y cumplimiento sin modificar el inventario actual', () => {
  const octubre = calcularResumen(datos, administrador, filtros, '2026-10-20');
  assert.equal(octubre.avancePreventivo.total, 26);
  assert.equal(octubre.avancePreventivo.completados, 22);
  assert.equal(octubre.avancePreventivo.porcentaje, 84.6);
  const vacio = calcularResumen(
    datos,
    administrador,
    { ...filtros, periodo: '2024-01' },
    '2026-10-20',
  );
  assert.equal(vacio.maquinas.length, octubre.maquinas.length);
  assert.equal(vacio.avancePreventivo.porcentaje, null);
  assert.equal(vacio.llamadas.length, 0);
  assert.equal(vacio.actividad.length, 0);
  assert.deepEqual(
    octubre.evolucion.map((fila) => fila.periodo),
    [
      '2025-11',
      '2025-12',
      '2026-01',
      '2026-02',
      '2026-03',
      '2026-04',
      '2026-05',
      '2026-06',
      '2026-07',
      '2026-08',
      '2026-09',
      '2026-10',
    ],
  );
  for (const mes of octubre.evolucion)
    assert.equal(
      mes.cantidad,
      llamadas.filter((fila) => fila.fecha.startsWith(mes.periodo)).length,
    );
});

test('prioridades conservan identidad y antigüedad; actividad reciente excluye fechas futuras', () => {
  const resumen = calcularResumen(datos, administrador, filtros, '2026-10-20');
  assert.equal(resumen.prioridades.length, 16);
  assert.ok(resumen.prioridades.slice(0, 9).every((fila) => fila.estado === 'Parado'));
  assert.equal(resumen.prioridades[0]!.codigo, '67NE3485');
  assert.ok(resumen.actividad.every((fila) => fila.fecha.slice(0, 10) <= '2026-10-20'));
  assert.equal(new Set(resumen.actividad.map((fila) => fila.id)).size, resumen.actividad.length);
  assert.ok(
    resumen.actividad.every(
      (fila, indice) => !indice || resumen.actividad[indice - 1]!.fecha >= fila.fecha,
    ),
  );
  for (const fila of resumen.actividad)
    assert.ok(
      maquinas.some((equipo) => equipo.id === fila.idMaquina && equipo.locacion === fila.locacion),
    );
});
