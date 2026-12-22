import { FilterField, FilterSelect } from './filterControls';
import { StatusBadge } from '../feedback/statusBadge';

export function StatusFilter({
  value,
  options,
  onChange,
  label = 'Estado',
  placeholder = 'Todos los estados',
  className = '',
  disabled = false,
  maintenance = false,
}: {
  value: string | string[];
  options: readonly string[];
  onChange: (value: string[]) => void;
  label?: string;
  placeholder?: string;
  className?: string;
  disabled?: boolean;
  maintenance?: boolean;
}) {
  const selected = Array.isArray(value) ? value : value ? [value] : [];
  return (
    <FilterField label={label} className={`shared-status-filter ${className}`}>
      <FilterSelect<string[]>
        aria-label={label}
        disabled={disabled}
        mode="multiple"
        value={selected}
        onChange={onChange}
        options={options.map((status) => ({
          value: status,
          label: <StatusBadge status={status} maintenance={maintenance} />,
        }))}
        allowClear
        placeholder={placeholder}
        showSearch={{
          filterOption: (input, option) =>
            String(option?.value ?? '')
              .toLocaleLowerCase('es')
              .includes(input.toLocaleLowerCase('es')),
        }}
      />
    </FilterField>
  );
}
