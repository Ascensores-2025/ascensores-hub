export function machineStatus(status: string | null): string {
  const value = status?.trim() ?? '';
  switch (value.toLocaleUpperCase('es')) {
    case 'OPERATIVO': return 'Operativo';
    case 'INOPERATIVO':
    case 'PARADO': return 'Parado / Inoperativo';
    case 'PROVISIONAL': return 'Provisional';
    default: return value || 'Sin registrar';
  }
}
