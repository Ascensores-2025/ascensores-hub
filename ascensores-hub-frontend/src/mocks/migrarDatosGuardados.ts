/** Lee los registros anteriores sin borrar sesiones, clientes ni usuarios. */
const equivalencias: Record<string, string> = {
  name: 'nombre',
  username: 'nombreUsuario',
  role: 'rol',
  clientId: 'idCliente',
  locations: 'locaciones',
  active: 'activo',
};

export function migrarDatosGuardados(valor: unknown): unknown {
  if (Array.isArray(valor)) return valor.map(migrarDatosGuardados);
  if (valor === null || typeof valor !== 'object') return valor;
  const registro = valor as Record<string, unknown>;
  const resultado: Record<string, unknown> = {};
  for (const [clave, contenido] of Object.entries(registro)) {
    const destino = Object.hasOwn(equivalencias, clave) ? equivalencias[clave]! : clave;
    // En un registro mixto prevalece la versión que ya está en español.
    if (destino !== clave && Object.hasOwn(registro, destino)) continue;
    resultado[destino] = migrarDatosGuardados(contenido);
  }
  return resultado;
}
