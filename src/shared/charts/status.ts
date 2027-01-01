/** A status's words (Insights #101, the admin's bot engine #175); drawn by StatusPill. */
export type Status = 'good' | 'warning' | 'critical' | 'unknown';

export const STATUS_LABELS: Record<Status, string> = {
  good: 'Healthy',
  warning: 'Degraded',
  critical: 'Down or failing',
  unknown: 'No data yet',
};
