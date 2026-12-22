import type { Cliente, UsuarioPortal, Sesion } from '../types/modelosDominio';
import {
  clientes,
  mantenimientosCorrectivos,
  llamadas,
  maquinas,
  mantenimientosPreventivos,
  usuariosPortal,
} from './datosSimulados';

const memory = new Map<string, unknown>();
function read<T>(key: string, fallback: T): T {
  return structuredClone((memory.get(key) as T | undefined) ?? fallback);
}
function write<T>(key: string, value: T): T {
  memory.set(key, structuredClone(value));
  return structuredClone(value);
}
function upsert<T extends { id: string }>(key: string, record: T, initial: T[]): T {
  const records = read(key, initial);
  const index = records.findIndex((item) => item.id === record.id);
  if (index < 0) records.push(record);
  else records[index] = record;
  write(key, records);
  return structuredClone(record);
}

// Repositorio de datos ficticios en memoria para pruebas.
export const repositorioSimulado = {
  listarMaquinas: async () => structuredClone(maquinas),
  listarClientes: async () => read('clients:bcp-v1', clientes),
  listarUsuarios: async () => read('users:bcp-v1', usuariosPortal),
  listarLlamadas: async () => structuredClone(llamadas),
  listarMantenimientosPreventivos: async () => structuredClone(mantenimientosPreventivos),
  listarMantenimientosCorrectivos: async () => structuredClone(mantenimientosCorrectivos),
  guardarCliente: async (client: Cliente) => upsert('clients:bcp-v1', client, clientes),
  guardarUsuario: async (user: UsuarioPortal) => upsert('users:bcp-v1', user, usuariosPortal),
  obtenerSesion: (): Sesion | null => read<Sesion | null>('session', null),
  guardarSesion: (session: Sesion): Sesion => write('session', session),
  cerrarSesion: (): void => {
    memory.delete('session');
  },
};
