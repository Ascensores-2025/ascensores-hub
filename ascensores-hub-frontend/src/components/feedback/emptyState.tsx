import type { ReactNode } from 'react';
import { Button } from 'antd';
import { ChartNoAxesCombined, CircleCheck, Inbox, SearchX } from 'lucide-react';
import './emptyState.css';

export function EmptyState({
  title = 'Sin resultados',
  description,
  kind = 'data',
  chart = false,
  compact = false,
  action,
  onReset,
}: {
  title?: string;
  description?: string;
  kind?: 'data' | 'filtered' | 'success';
  chart?: boolean;
  compact?: boolean;
  action?: ReactNode;
  onReset?: () => void;
}) {
  const Icon =
    kind === 'success'
      ? CircleCheck
      : kind === 'filtered'
        ? SearchX
        : chart
          ? ChartNoAxesCombined
          : Inbox;
  return (
    <div
      className={`portal-empty-state ${chart ? 'portal-empty-state-chart' : ''} ${compact ? 'portal-empty-state-compact' : ''}`}
    >
      <Icon
        className={`portal-empty-state-icon portal-empty-state-icon-${kind}`}
        size={28}
        strokeWidth={1.5}
        aria-hidden="true"
      />
      <strong>{title}</strong>
      {description && <p>{description}</p>}
      {action ??
        (onReset && (
          <Button size="small" onClick={onReset}>
            Restablecer filtros
          </Button>
        ))}
    </div>
  );
}
