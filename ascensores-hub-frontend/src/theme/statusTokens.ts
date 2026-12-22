// Colores compartidos por filtros, etiquetas y gráficos de estados.
const operativo = { color: '#15803D', background: '#E8F8F5' };
const parado = { color: '#E74C3C', background: '#FDECEC' };
const provisional = { color: '#C2410C', background: '#FFEDD5' };
const pendiente = { color: '#C2410C', background: '#FFEDD5' };
const neutral = { color: '#4D6585', background: '#EAEDED' };
const programmed = { color: '#16549A', background: '#E1EFFF' };
export const statusTokens: Record<string, { color: string; background: string }> = {
  Operativo: operativo,
  Parado: parado,
  'Parado / Inoperativo': parado,
  Provisional: provisional,
  Activo: operativo,
  Desactivado: neutral,
  Inactivo: neutral,
  Pendiente: pendiente,
  'En atención': provisional,
  'En curso': programmed,
  'Pendiente de firma': provisional,
  'Pendiente de aprobación': provisional,
  Resuelta: operativo,
  Programado: programmed,
  Completado: operativo,
  Completo: operativo,
  Rechazado: parado,
  Observado: provisional,
  Anulado: neutral,
  "Regularizar firma": provisional,
  Vencido: parado,
};
export const getStatusToken = (status: string) => statusTokens[status] ?? neutral;
export const getMaintenanceStatusToken = (status: string) =>
  status === 'Pendiente' ? { color: '#E55934', background: '#fff4e5' } : getStatusToken(status);
