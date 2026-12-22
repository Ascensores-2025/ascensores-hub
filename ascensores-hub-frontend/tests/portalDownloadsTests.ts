import assert from 'node:assert/strict';
import test from 'node:test';
import { selectionDownloadRequest, certificatePath } from '../src/api/portalDownloads';

test('an official export sends only server record IDs', () => {
  const [, options] = selectionDownloadRequest('emergencias', ['17', 20], 'xlsx');
  assert.deepEqual(JSON.parse(String(options.body)), { ids: [17, 20] });
  assert.equal(options.method, 'POST');
  assert.throws(() => selectionDownloadRequest('emergencias', ['demo'], 'xlsx'));
});

test('certificate previews use the SISMAN task number for all service types', () => {
  assert.equal(certificatePath('preventivos', 581452), '/exports/preventivos/tareas/581452/certificate');
  assert.equal(certificatePath('correctivos', 582387), '/exports/correctivos/tareas/582387/certificate');
  assert.equal(certificatePath('emergencias', '581844'), '/exports/emergencias/tareas/581844/certificate');
  assert.throws(() => certificatePath('emergencias', '../demo'));
});
