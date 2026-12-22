import { Tag } from 'antd';
import { getMaintenanceStatusToken, getStatusToken } from '../../theme/statusTokens';
export function StatusBadge({ status, maintenance = false }: { status: string; maintenance?: boolean }) {
  const token = maintenance ? getMaintenanceStatusToken(status) : getStatusToken(status);
  return (
    <Tag
      variant="filled"
      className="status-badge"
      style={{ color: token.color, background: token.background }}
    >
      {status || 'Sin estado'}
    </Tag>
  );
}
