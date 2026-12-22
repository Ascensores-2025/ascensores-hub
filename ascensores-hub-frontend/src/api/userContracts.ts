import type { UsuarioPortal, VistaPortal } from '../types/modelosDominio';

export interface ApiUser {
  id_usuario: string;
  id_rol: number;
  nombre_completo: string;
  nombre_usuario: string;
  correo?: string | null;
  estado: string;
  eliminado: boolean;
}

export interface ApiUserClient {
  id_usuario_cliente: string;
  id_usuario: string;
  id_cliente: number;
  tipo_acceso: string;
  eliminado: boolean;
  fecha_deshabilitacion?: string | null;
}

export interface ApiLocal {
  id_local: number;
  id_cliente: string;
  nombre: string;
  eliminado: boolean;
}

export interface ApiViewAccess {
  id_usuario_cliente: string;
  id_local: number;
  id_vista: number;
  eliminado: boolean;
  fecha_deshabilitacion?: string | null;
}

export interface ApiView {
  id_vista: number;
  codigo: string;
  eliminado: boolean;
}

export interface ApiRole {
  id_rol: number;
  codigo: string;
  eliminado: boolean;
}

export function usersFromApi(
  users: ApiUser[],
  assignments: ApiUserClient[],
  locals: ApiLocal[],
  accesses: ApiViewAccess[],
  views: ApiView[],
  roles: ApiRole[],
  clients: { id: number; id_cliente: string }[],
): UsuarioPortal[] {
  const viewCodes: Record<string, VistaPortal> = Object.fromEntries(views.filter((view) => !view.eliminado).map((view) => [view.codigo, view.codigo]));
  return assignments.flatMap((assignment) => {
    const user = users.find(
      (value) => value.id_usuario === assignment.id_usuario && !value.eliminado,
    );
    const role = roles.find((value) => value.id_rol === user?.id_rol && !value.eliminado);
    if (
      !user ||
      !role ||
      !['admin', 'cliente'].includes(role.codigo) ||
      assignment.eliminado ||
      assignment.fecha_deshabilitacion
    )
      return [];
    const vistasPorLocacion: Record<string, VistaPortal[]> = {};
    const clientCode = clients.find((client) => client.id === assignment.id_cliente)?.id_cliente;
    for (const local of locals.filter(
      (value) => value.id_cliente === clientCode && !value.eliminado,
    )) {
      const allowedViews = views.filter(
        (view) =>
          !view.eliminado &&
          viewCodes[view.codigo] &&
          (assignment.tipo_acceso === 'completo' ||
            accesses.some(
              (access) =>
                access.id_usuario_cliente === assignment.id_usuario_cliente &&
                access.id_local === local.id_local &&
                access.id_vista === view.id_vista &&
                !access.eliminado &&
                !access.fecha_deshabilitacion,
            )),
      );
      if (assignment.tipo_acceso === 'completo' || allowedViews.length)
        vistasPorLocacion[local.nombre] = allowedViews.map((view) => viewCodes[view.codigo]!);
    }
    return [
      {
        id: user.id_usuario,
        idRol: user.id_rol,
        nombre: user.nombre_completo,
        nombreUsuario: user.nombre_usuario,
        correo: user.correo ?? '',
        rol: 'Cliente',
        rolCliente: role.codigo === 'admin' ? 'Administrador' : 'Responsable de sede',
        idCliente: String(assignment.id_cliente),
        activo: user.estado === 'activo',
        locaciones: Object.keys(vistasPorLocacion),
        vistasPorLocacion,
      },
    ];
  });
}
