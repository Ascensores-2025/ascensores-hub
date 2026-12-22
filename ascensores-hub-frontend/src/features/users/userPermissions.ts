import type { Cliente, UsuarioPortal } from '../../types/modelosDominio';
export function prepararUsuario(user: UsuarioPortal, cliente: Cliente): UsuarioPortal {
  const locaciones = user.locaciones.filter((localId) => cliente.locaciones.includes(localId));
  return {
    ...user,
    rol: 'Cliente',
    idCliente: cliente.id,
    locaciones,
    vistasPorLocacion: Object.fromEntries(
      locaciones.map((localId) => [localId, user.vistasPorLocacion?.[localId] ?? []]),
    ),
  };
}
