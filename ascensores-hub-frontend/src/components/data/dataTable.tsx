import type { ReactNode } from 'react';
import { useViewState } from '../../hooks/useViewState';
import { Button, Input, Space, Table, type TableProps } from 'antd';
import type {
  FilterDropdownProps,
  ColumnsType,
  FilterValue,
  SortOrder,
} from 'antd/es/table/interface';
import { ListFilter, Search } from 'lucide-react';
import './dataTable.css';
import { EmptyState } from '../feedback/emptyState';
export interface ColumnaDatos<T> {
  key: string;
  width?: number;
  fixed?: 'left' | 'right';
  label: ReactNode;
  render?: (row: T) => ReactNode;
  sortValue?: (row: T) => string | number;
  filterable?: boolean;
  filterDropdown?: ReactNode;
  filterActive?: boolean;
  filterPlaceholder?: string;
  filterText?: (row: T) => string;
  /** Opciones discretas comparadas por igualdad, sin coincidencias parciales. */
  filterOptions?: { text: string; value: string }[];
}
export function DataTable<T extends object>({
  rows,
  columns,
  getRowId,
  emptyMessage = 'No hay resultados para estos filtros.',
  minWidth,
  initialSort,
  emptyTitle,
  emptyAction,
  onResetFilters,
  onRowSelect,
  selectedRowId,
  serverPagination,
  initialPageSize = 6,
  fixedPageSize,
  loading = false,
}: {
  rows: T[];
  columns: ColumnaDatos<T>[];
  getRowId: (row: T) => string;
  emptyMessage?: string;
  minWidth?: number;
  initialSort?: { key: string; order: SortOrder };
  emptyTitle?: string;
  emptyAction?: ReactNode;
  onResetFilters?: () => void;
  onRowSelect?: (row: T) => void;
  selectedRowId?: string | null;
  initialPageSize?: number;
  fixedPageSize?: number;
  loading?: boolean;
  serverPagination?: {
    current: number;
    pageSize: number;
    total: number;
    sortKey: string;
    sortOrder: SortOrder;
    sortableKeys?: string[];
    filters?: Record<string, FilterValue | null>;
    onChange: (page: number, pageSize: number, sortKey: string, sortOrder: SortOrder, filters: Record<string, FilterValue | null>) => void;
  };
}) {
  const [view, setView] = useViewState<{
    page: number;
    size: number;
    sortKey: string;
    sortOrder: SortOrder;
    filters: Record<string, FilterValue | null>;
  }>(`table:${columns.map((column) => column.key).join(',')}${initialPageSize === 6 ? '' : `:size-${initialPageSize}`}`, {
    page: 1,
    size: initialPageSize,
    sortKey: initialSort?.key ?? '',
    sortOrder: initialSort?.order ?? null,
    filters: {},
  });
  const { page } = view;
  const size = fixedPageSize ?? view.size;
  const handleChange: NonNullable<TableProps<T>['onChange']> = (pagination, filters, sorter) => {
    const sort = Array.isArray(sorter) ? sorter[0] : sorter;
    if (serverPagination) {
      setView({
        page: pagination.current ?? 1,
        size: pagination.pageSize ?? serverPagination.pageSize,
        sortKey: String(sort?.columnKey ?? ''),
        sortOrder: sort?.order ?? null,
        filters,
      });
      serverPagination.onChange(pagination.current ?? 1, pagination.pageSize ?? serverPagination.pageSize, String(sort?.columnKey ?? ''), sort?.order ?? null, filters);
      return;
    }
    setView({
      page: pagination.current ?? 1,
      size: pagination.pageSize ?? size,
      sortKey: String(sort?.columnKey ?? ''),
      sortOrder: sort?.order ?? null,
      filters,
    });
  };
  const read = (row: T, key: string) => (row as Record<string, unknown>)[key];
  const mapped: ColumnsType<T> = columns.map((column) => ({
    key: column.key,
    width: column.width,
    title: column.label,
    fixed: column.fixed,
    sortOrder: serverPagination
      ? serverPagination.sortKey === column.key ? serverPagination.sortOrder : null
      : view.sortKey === column.key ? view.sortOrder : null,
    filteredValue: serverPagination ? (serverPagination.filters ? serverPagination.filters[column.key] ?? null : view.filters[column.key] ?? null) : column.filterable ? (view.filters[column.key] ?? null) : undefined,
    sorter: serverPagination
      ? serverPagination.sortableKeys?.includes(column.key) ? true : undefined
      :
      column.key === 'actions'
        ? undefined
        : (a, b) =>
            String(column.sortValue?.(a) ?? read(a, column.key) ?? '').localeCompare(
              String(column.sortValue?.(b) ?? read(b, column.key) ?? ''),
              'es',
              { numeric: true },
            ),
    filters: column.filterable ? column.filterOptions : undefined,
    filterDropdown: column.filterDropdown ?? (
      column.filterable && !column.filterOptions
        ? ({ setSelectedKeys, selectedKeys, confirm, clearFilters }: FilterDropdownProps) => (
            <div
              className="data-table-filter-dropdown"
              onKeyDown={(event) => event.stopPropagation()}
            >
              <Input
                autoFocus
                allowClear
                aria-label={column.filterPlaceholder ?? `Filtrar ${column.key}`}
                placeholder={column.filterPlaceholder ?? `Buscar ${column.key}`}
                prefix={<Search size={14} aria-hidden="true" />}
                value={String(selectedKeys[0] ?? '')}
                onChange={(event) =>
                  setSelectedKeys(event.target.value ? [event.target.value] : [])
                }
                onPressEnter={() => confirm()}
              />
              <Space>
                <Button
                  type="primary"
                  size="small"

                  icon={<Search size={13} aria-hidden="true" />}
                  onClick={() => confirm()}
                >
                  Filtrar
                </Button>
                <Button
                  size="small"

                  onClick={() => {
                    clearFilters?.();
                    confirm();
                  }}
                >
                  Limpiar
                </Button>
              </Space>
            </div>
          )
        : undefined),
    filterIcon: column.filterable || column.filterDropdown
      ? (filtered) => (
          <ListFilter size={14} aria-hidden="true" color={filtered || column.filterActive ? '#16549a' : undefined} />
        )
      : undefined,
    onFilter: !serverPagination && column.filterable
      ? (value, row) =>
          column.filterOptions
            ? String(column.filterText?.(row) ?? read(row, column.key) ?? '') === String(value)
            : String(column.filterText?.(row) ?? read(row, column.key) ?? '')
                .toLocaleLowerCase('es')
                .includes(String(value).toLocaleLowerCase('es'))
      : undefined,
    render: (_, row) => (column.render ? column.render(row) : String(read(row, column.key) ?? '—')),
  }));
  const hasVisibleRows = serverPagination ? rows.length > 0 : rows.some((row) =>
    columns.every((column) => {
      const values = view.filters[column.key];
      return (
        !column.filterable ||
        !values?.length ||
        values.some((value) =>
          column.filterOptions
            ? String(column.filterText?.(row) ?? read(row, column.key) ?? '') === String(value)
            : String(column.filterText?.(row) ?? read(row, column.key) ?? '')
                .toLocaleLowerCase('es')
                .includes(String(value).toLocaleLowerCase('es')),
        )
      );
    }),
  );
  if (!loading && !hasVisibleRows && !columns.some((column) => column.filterDropdown))
    return (
      <div className="data-table">
        <EmptyState
          title={
            Object.values(view.filters).some((value) => value?.length)
              ? 'Sin coincidencias en la tabla'
              : (emptyTitle ?? 'Sin resultados')
          }
          description={
            Object.values(view.filters).some((value) => value?.length)
              ? 'Ningún registro coincide con los filtros de las columnas.'
              : emptyMessage
          }
          kind={
            onResetFilters || Object.values(view.filters).some((value) => value?.length)
              ? 'filtered'
              : 'data'
          }
          action={emptyAction}
          onReset={
            Object.values(view.filters).some((value) => value?.length) || onResetFilters
              ? () => {
                  setView((current) => ({ ...current, page: 1, filters: {} }));
                  onResetFilters?.();
                }
              : undefined
          }
        />
      </div>
    );
  return (
    <div className="data-table">
      <Table<T>
        loading={loading}
        onChange={handleChange}
        size="small"

        dataSource={rows}
        columns={mapped}
        rowKey={getRowId}
        rowClassName={(row) =>
          onRowSelect
            ? `data-table-selectable-row ${getRowId(row) === selectedRowId ? 'is-selected' : ''}`
            : ''
        }
        onRow={
          onRowSelect
            ? (row) => ({
                tabIndex: 0,
                'aria-selected': getRowId(row) === selectedRowId,
                onClick: (event) => {
                  // Los controles internos conservan su propia acción sin seleccionar la fila.
                  if (
                    (event.target as HTMLElement).closest(
                      'button, a, input, select, textarea, label, [role="button"], [role="combobox"]',
                    )
                  )
                    return;
                  onRowSelect(row);
                },
                onKeyDown: (event) => {
                  if (event.target !== event.currentTarget) return;
                  if (event.key === 'Enter' || event.key === ' ') {
                    event.preventDefault();
                    onRowSelect(row);
                  }
                },
              })
            : undefined
        }
        scroll={{ x: minWidth ?? 'max-content' }}
        tableLayout={minWidth ? 'fixed' : 'auto'}
        pagination={{
          current: serverPagination?.current ?? Math.min(page, Math.max(1, Math.ceil(rows.length / size))),
          pageSize: serverPagination?.pageSize ?? size,
          pageSizeOptions: [6, 12, 24],
          showSizeChanger: fixedPageSize === undefined,
          total: serverPagination?.total,
          showTotal: (total, range) => `${range[0]}–${range[1]} de ${total}`,
        }}
      />
    </div>
  );
}
