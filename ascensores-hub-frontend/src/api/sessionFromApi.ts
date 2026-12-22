import type { Sesion } from '../types/modelosDominio';

export function sessionFromApi(value: unknown): Sesion {
  if (!value || typeof value !== 'object') throw new Error('Sesión inválida');
  const data = value as Record<string, unknown>;
  const { nombre_completo: name, puede_administrar_portal: canAdminister, id_cliente: clientId } = data;
  if (typeof name !== 'string' || !name.trim() || typeof canAdminister !== 'boolean') {
    throw new Error('Sesión inválida');
  }
  if (canAdminister && clientId === null) return { nombre: name, rol: 'Administrador', idCliente: '' };
  if (!canAdminister && typeof clientId === 'number' && Number.isSafeInteger(clientId) && clientId > 0) {
    return { nombre: name, rol: 'Cliente', idCliente: String(clientId) };
  }
  throw new Error('Sesión sin ámbito válido');
}
