/** A status with its icon and word, never colour alone (#101). */
import { STATUS_LABELS, type Status } from '../health.ts';
import { STATUS_COLORS } from '../../../shared/charts/palette.ts';

const ICONS: Record<Status, string> = { good: '●', warning: '▲', critical: '■', unknown: '○' };

export function StatusPill({ status, label }: { status: Status; label?: string }) {
  return (
    <span className="inline-flex items-center gap-1.5 text-sm">
      <span aria-hidden style={{ color: STATUS_COLORS[status] }}>
        {ICONS[status]}
      </span>
      <span>{label ?? STATUS_LABELS[status]}</span>
    </span>
  );
}
