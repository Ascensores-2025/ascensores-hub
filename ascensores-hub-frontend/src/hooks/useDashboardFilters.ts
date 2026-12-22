import { useCallback } from 'react';
import { useViewState } from './useViewState';

export interface FiltrosPanel {
  idCliente: string;
  locacion: string | string[];
  estado: string | string[];
  busqueda: string;
  mes: string | string[];
}
const initialFilters: FiltrosPanel = {
  idCliente: '',
  locacion: '',
  estado: '',
  busqueda: '',
  mes: '',
};

export function useDashboardFilters() {
  const [filters, setFilters, restored] = useViewState<FiltrosPanel>('filters', initialFilters);
  const setFilter = useCallback((key: keyof FiltrosPanel, value: string | string[]) => {
    setFilters((previous) => ({
      ...previous,
      [key]: value,
      ...(key === 'idCliente' ? { locacion: '' } : {}),
    }));
  }, []);
  const resetFilters = useCallback(() => setFilters({ ...initialFilters }), []);
  return { filters, setFilter, resetFilters, restored };
}
