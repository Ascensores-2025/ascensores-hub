import { correctiveCertificate } from '../src/api/correctiveContracts.ts';
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  llamadas,
  maquinas,
  mantenimientosPreventivos,
  mantenimientosCorrectivos,
} from '../src/mocks/datosSimulados.ts';
import { createServiceCertificatePdf } from '../src/components/data/serviceCertificatePdf.ts';

test('genera un PDF descargable con los datos de cada tipo de servicio', () => {
  for (const record of [
    llamadas[0]!,
    mantenimientosPreventivos[0]!,
    mantenimientosCorrectivos[0]!,
  ]) {
    const pdf = createServiceCertificatePdf(
      record,
      maquinas.find((machine) => machine.id === record.idMaquina),
    );
    const content = pdf.output();
    assert.ok(content.startsWith('%PDF-'));
    assert.ok(content.includes(record.id));
    assert.ok(content.includes(record.locacion));
    assert.ok(content.includes('Certificado de servicio'));
    assert.equal(pdf.output('blob').type, 'application/pdf');
  }
});

test('el PDF conserva textos largos sin perder contenido al cambiar de página', () => {
  const record = {
    ...mantenimientosCorrectivos[0]!,
    descripcion: 'Trabajo detallado. '.repeat(1000) + 'FIN DEL TRABAJO',
  };
  const pdf = createServiceCertificatePdf(record);
  assert.ok(pdf.getNumberOfPages() > 1);
  assert.ok(pdf.output().includes('FIN DEL TRABAJO'));
});

test('el certificado real conserva observación y llegada ausente sin monto ni texto de demostración', () => {
  const record = correctiveCertificate({
    numero_registro: 42, fecha_llegada: null, fecha_salida: null, fecha_periodo: '2026-11-01',
    trabajo: 'Trabajo', observacion: 'Detalle real', local: 'Sede', distrito: null,
    unidad: 'U1', maquina: 'Equipo', estado: null, tecnico: null, supervisor: null,
  } as never);
  const content = createServiceCertificatePdf(record, undefined, true).output();
  assert.ok(content.startsWith('%PDF-'));
  assert.ok(content.includes('No disponible'));
  assert.ok(content.includes('Detalle real'));
  assert.ok(!content.includes('Monto'));
  assert.ok(!content.includes('datos de demostraci'));
});
