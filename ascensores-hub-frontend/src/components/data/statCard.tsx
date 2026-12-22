import { getStatusToken } from '../../theme/statusTokens';
export function StatCard({
  label,
  value,
  detail,
  tone,
}: {
  label: string;
  value: string | number;
  detail?: string;
  tone?: string;
}) {
  return (
    <article className="stat-card">
      <span>{label}</span>
      <strong style={tone ? { color: getStatusToken(tone).color } : undefined}>{value}</strong>
      {detail && <small>{detail}</small>}
    </article>
  );
}
