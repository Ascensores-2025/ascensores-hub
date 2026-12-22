import type { Llamada } from '../types/modelosDominio';

export const estadosMaquina = ['Operativo', 'Parado', 'Provisional'] as const;
export const estadosEmergencia = [...estadosMaquina, 'Pendiente'] as const;

export function emergencyStatus(call: Llamada): string {
  // Una llamada sin atender es pendiente, aunque la máquina figure como operativa.
  if (call.estadoCatalogo !== undefined) return call.estadoCatalogo ?? 'Sin estado';
  return call.estado === 'Pendiente' ? 'Pendiente' : call.estadoOperativo;
}
