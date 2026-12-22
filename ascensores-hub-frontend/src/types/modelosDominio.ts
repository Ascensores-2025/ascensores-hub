/** Contratos de consulta del portal. Correspondencia con el modelo normalizado: docs/modelosDominio.md. */
export type EstadoOperativo = 'Operativo' | 'Parado' | 'Provisional';
export type RolUsuario = 'Administrador' | 'Cliente';
export interface Maquina {
  idLocal?: string;
  id: string;
  codigo: string;
  nombre: string;
  marca: string;
  modelo: string;
  tecnico?: string;
  supervisor?: string;
  fechaInstalacion?: string;
  edad?: number;
  anioInstalacion?: number;
  capacidadKg?: number;
  capacidadPersonas?: number;
  categoria?: string;
  locacion: string;
  idCliente: string;
  estado: EstadoOperativo;
  /** Fecha de inicio del estado Parado, cuando está registrada. */
  fechaInicioInoperatividad?: string;
  ultimoMantenimiento: string;
}
export interface Cliente {
  id: string;
  nombre: string;
  ruc: string;
  locaciones: string[];
  activo: boolean;
  codigoCliente?: string | null;
  claseCliente?: string | null;
  documento?: string | null;
  contacto?: string | null;
  correoContacto?: string | null;
  telefonoContacto?: string | null;
  edificio?: string | null;
  direccion?: string | null;
  distrito?: string | null;
  provincia?: string | null;
  departamento?: string | null;
  estado?: string | null;
  grupoEspecial?: string | null;
  lineaNegocio?: string | null;
  tipoContrato?: string | null;
  vendedor?: string | null;
  eliminado?: boolean;
  fechaCreacion?: string | null;
  fechaActualizacion?: string | null;
  fechaEliminacion?: string | null;
  idUsuarioCreacion?: string | null;
  idUsuarioActualizacion?: string | null;
  idUsuarioEliminacion?: string | null;
}
export type VistaPortal = string;
export interface RolCliente {
  idRol: number;
  codigo: 'admin' | 'cliente';
  nombre: string;
  eliminado: boolean;
}
export interface UsuarioPortal {
  idRol?: number;
  apellido?: string;
  correo?: string;
  rolCliente?: 'Administrador' | 'Responsable de sede';
  vistasPorLocacion?: Record<string, VistaPortal[]>;
  id: string;
  nombre: string;
  nombreUsuario: string;
  rol: RolUsuario;
  idCliente: string;
  locaciones: string[];
  activo: boolean;
}
export const codigosReclamoFinal = ['AA', 'A', 'B', 'C', 'D', 'R', 'O'] as const;
export type CodigoReclamoFinal = (typeof codigosReclamoFinal)[number];
export interface Llamada {
  ticket?: string | null;
  estadoCatalogo?: string | null;
  idEstadoMantenimiento?: number | null;
  idLocal?: string;
  permiteExportar?: boolean;
  /** Texto reportado por quien realiza el reclamo. */
  reclamo?: string;
  id: string;
  idMaquina: string;
  codigoMaquina?: string;
  ubicacionMaquina?: string;
  idCliente: string;
  locacion: string;
  fecha: string;
  tipo: string;
  grupo: string;
  subgrupo: string;
  estado: 'Pendiente' | 'En atención' | 'Resuelta' | 'Rechazado';
  minutos: number;
  elementoUtilizado: string;
  observacion: string;
  /** Estado asociado a la atención; si la llamada sigue sin atender, se muestra Pendiente. */
  estadoOperativo: EstadoOperativo;
  /** Responsable de emergencia de esta llamada, cuando está registrado. */
  mecanicoEmergencia?: string;
  /** Código de identificación del tipo final; no representa la descripción del reclamo. */
  tipoReclamoFinal?: string;
}
export interface MantenimientoPreventivo {
  id: string;
  idMaquina: string;
  idCliente: string;
  locacion: string;
  fecha: string;
  estado: 'Completado' | 'En curso' | 'Pendiente';
  motivoPendiente?: 'Pendiente de firma' | 'Pendiente de aprobación';
  tecnico: string;
  supervisor?: string;
  servicio?: string;
  fechaFin?: string;
  codigoMaquina?: string;
  ubicacionMaquina?: string;
}
export interface MantenimientoCorrectivo {
  id: string;
  idMaquina: string;
  idCliente: string;
  locacion: string;
  distrito: string;
  fecha: string;
  fechaFin?: string;
  descripcion: string;
  estado: 'Completado' | 'En curso' | 'Pendiente';
  monto: number;
  duracionMinutos?: number;
  tecnico: string;
  supervisor?: string;
}
export interface Sesion {
  nombre: string;
  rol: RolUsuario;
  idCliente: string;
}
