/**
 * Green / amber / red for the server's numbers (#101). The thresholds are a judgment for a small
 * single-server game: changing one is a one-line edit here.
 */
import type { InsightsSummary } from './model.ts';

export type Status = 'good' | 'warning' | 'critical' | 'unknown';

export const STATUS_LABELS: Record<Status, string> = {
  good: 'Healthy',
  warning: 'Degraded',
  critical: 'Down or failing',
  unknown: 'No data yet',
};

/** [good below, warning below]; at or above the second → critical. */
export const THRESHOLDS = {
  p95Ms: [300, 1000],
  serverErrorRate: [0.01, 0.05],
  eventLoopP99Ms: [50, 200],
  databaseMs: [100, 500],
  memoryRssMb: [512, 1024],
} as const;

export function statusOf(value: number | null, [good, warning]: readonly [number, number]): Status {
  if (value === null) return 'unknown';
  if (value < good) return 'good';
  return value < warning ? 'warning' : 'critical';
}

export interface HealthCheck {
  id: 'database' | 'response' | 'errors' | 'eventLoop' | 'memory';
  label: string;
  status: Status;
}

export function healthChecks(server: InsightsSummary['server']): HealthCheck[] {
  return [
    {
      id: 'database',
      label: 'Database',
      status:
        server.database.status === 'down'
          ? 'critical'
          : statusOf(server.database.queryMs, THRESHOLDS.databaseMs),
    },
    {
      id: 'response',
      label: 'Response time (p95)',
      status: statusOf(server.traffic.responseMs.p95, THRESHOLDS.p95Ms),
    },
    {
      id: 'errors',
      label: 'Server errors',
      status: statusOf(server.traffic.serverErrorRate, THRESHOLDS.serverErrorRate),
    },
    {
      id: 'eventLoop',
      label: 'Event-loop delay',
      status: statusOf(server.eventLoopDelayMs.p99, THRESHOLDS.eventLoopP99Ms),
    },
    {
      id: 'memory',
      label: 'Memory',
      status: statusOf(server.memory.rssMb, THRESHOLDS.memoryRssMb),
    },
  ];
}

/** The worst check; "unknown" checks (no traffic yet) don't count against the server. */
export function overallStatus(checks: HealthCheck[]): Status {
  const known = checks.filter((c) => c.status !== 'unknown');
  if (known.length === 0) return 'unknown';
  if (known.some((c) => c.status === 'critical')) return 'critical';
  if (known.some((c) => c.status === 'warning')) return 'warning';
  return 'good';
}
