import { Input, Select, type InputProps, type SelectProps } from 'antd';
import { X } from 'lucide-react';
import { useId, type ComponentProps, type ReactNode, type MouseEvent } from 'react';

export function FilterGrid({ className = '', ...props }: ComponentProps<'div'>) {
  return <div {...props} className={`shared-filter-grid ${className}`} />;
}

export function FilterField({
  label,
  children,
  className = '',
  ...props
}: Omit<ComponentProps<'div'>, 'children'> & { label: ReactNode; children: ReactNode }) {
  const id = useId();
  return (
    <div {...props} className={`shared-filter-field ${className}`}>
      <span id={id} className="shared-filter-label">
        {label}
      </span>
      <div className="shared-filter-control" role="group" aria-labelledby={id}>
        {children}
      </div>
    </div>
  );
}

export function FilterChip({
  label,
  closable,
  onClose,
  disabled,
}: {
  label: ReactNode;
  closable?: boolean;
  disabled?: boolean;
  onClose?: (event: MouseEvent<HTMLElement>) => void;
}) {
  const title = typeof label === 'string' || typeof label === 'number' ? String(label) : undefined;
  return (
    <span className="shared-filter-chip" title={title}>
      <span className="shared-filter-chip-label">{label}</span>
      {closable && !disabled && (
        <button
          type="button"
          className="shared-filter-chip-remove"
          aria-label={`Quitar ${title ?? 'selección'}`}
          onMouseDown={(event) => {
            event.preventDefault();
            event.stopPropagation();
          }}
          onClick={(event) => {
            event.stopPropagation();
            onClose?.(event);
          }}
        >
          <X size={12} aria-hidden="true" />
        </button>
      )}
    </span>
  );
}

export function FilterSelect<ValueType = unknown>(
  props: Omit<
    SelectProps<ValueType>,
    'size' | 'maxTagCount' | 'maxTagTextLength' | 'maxTagPlaceholder' | 'tagRender'
  >,
) {
  return (
    <Select<ValueType>
      {...props}
      size="middle"
      variant="outlined"
      maxTagCount={1}
      maxTagTextLength={undefined}
      maxTagPlaceholder={(omitted) => `+${omitted.length}`}
      tagRender={(tag) => <FilterChip {...tag} />}
      className={`shared-filter-select ${props.className ?? ''}`}
    />
  );
}

export function FilterInput(props: InputProps) {
  return (
    <Input
      {...props}
      size="middle"
      variant="outlined"
      className={`shared-filter-input ${props.className ?? ''}`}
    />
  );
}
