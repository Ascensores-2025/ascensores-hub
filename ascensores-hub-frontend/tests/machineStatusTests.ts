import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import { machineStatus } from '../src/features/elevators/utils/machineStatus';
import { getStatusToken } from '../src/theme/statusTokens';

test('machine database statuses retain their visual colors', () => {
  assert.equal(getStatusToken(machineStatus('OPERATIVO')).color, getStatusToken('Operativo').color);
  assert.equal(getStatusToken(machineStatus('INOPERATIVO')).color, getStatusToken('Parado').color);
  assert.equal(machineStatus('INOPERATIVO'), 'Parado / Inoperativo');
  assert.equal(getStatusToken(machineStatus('PROVISIONAL')).color, getStatusToken('Provisional').color);
  assert.equal(machineStatus(null), 'Sin registrar');
});
