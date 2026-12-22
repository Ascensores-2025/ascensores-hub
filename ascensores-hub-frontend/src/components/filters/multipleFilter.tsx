import { FilterField, FilterSelect } from './filterControls';
import type { ReactNode } from 'react';

type OpcionFiltro<T> = { value: T; label: ReactNode };
export function MultipleFilter<T extends string | number>({
  label,
  value,
  options,
  onChange,
  className = '',
  disabled = false,
}: {
  label: string;
  value: T[];
  options: OpcionFiltro<T>[];
  onChange: (value: T[]) => void;
  className?: string;
  disabled?: boolean;
}) {
  return (
    <FilterField label={label} className={`emergency-filter ${className}`}>
      <FilterSelect<T[]>
        mode="multiple"
        aria-label={label}
        disabled={disabled}
        value={value}
        options={options}
        onChange={onChange}
        allowClear
        placeholder="Todos"
        showSearch={{ optionFilterProp: 'label' }}
        popupMatchSelectWidth={false}
        classNames={{ popup: { root: 'emergency-filter-popup' } }}
      />
    </FilterField>
  );
}
