/** Server health (#101): status checks, version, traffic and response times. */
import { ChartCard } from '../../../shared/charts/ChartCard.tsx';
import { SERIES } from '../../../shared/charts/palette.ts';
import { StatusPill } from '../../../shared/charts/StatusPill.tsx';
import { TimeSeriesChart } from '../../../shared/charts/TimeSeriesChart.tsx';
import { livePoints, peak } from '../derive.ts';
import {
  formatCount,
  formatDuration,
  formatMs,
  formatPercent,
  formatStep,
  RANGE_NAMES,
} from '../format.ts';
import { healthChecks, overallStatus, STATUS_LABELS, THRESHOLDS } from '../health.ts';
import type { InsightsSummary, InsightsTrends, Range } from '../model.ts';
import { Section } from '../../../shared/charts/Section.tsx';
import { Figure } from '../../../shared/charts/StatCard.tsx';

const startedFormat = new Intl.DateTimeFormat(undefined, {
  dateStyle: 'medium',
  timeStyle: 'short',
});

export function ServerSection({
  summary,
  trends,
  range,
  dimmed,
}: {
  summary: InsightsSummary;
  trends?: InsightsTrends;
  range: Range;
  dimmed: boolean;
}) {
  const server = summary.server;
  const traffic = server.traffic;
  const checks = healthChecks(server);
  const overall = overallStatus(checks);
  const values: Record<(typeof checks)[number]['id'], string> = {
    database:
      server.database.status === 'down' ? 'Not answering' : formatMs(server.database.queryMs),
    response: formatMs(traffic.responseMs.p95),
    errors: formatPercent(traffic.serverErrorRate),
    eventLoop: formatMs(server.eventLoopDelayMs.p99),
    memory: `${formatCount(server.memory.rssMb)} MB`,
  };
  const limits: Record<(typeof checks)[number]['id'], string> = {
    database: `healthy under ${THRESHOLDS.databaseMs[0]} ms`,
    response: `healthy under ${THRESHOLDS.p95Ms[0]} ms`,
    errors: `healthy under ${formatPercent(THRESHOLDS.serverErrorRate[0])}`,
    eventLoop: `healthy under ${THRESHOLDS.eventLoopP99Ms[0]} ms`,
    memory: `healthy under ${THRESHOLDS.memoryRssMb[0]} MB`,
  };
  const minutes = traffic.perMinute.map((m) => ({ t: Date.parse(m.at), requests: m.requests }));
  const live = trends ? livePoints(trends) : [];
  return (
    <Section title="Server health">
      <div className="rounded-card border border-line bg-sunken/40 p-4">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div className="text-lg font-semibold">
            <StatusPill status={overall} label={`Overall: ${STATUS_LABELS[overall]}`} />
          </div>
          <div className="text-sm text-ink-subtle">
            Version {server.version}
            {server.commit && ` · ${server.commit.slice(0, 7)}`} · Node {server.nodeVersion} · up{' '}
            {formatDuration(server.uptimeSeconds)} (since{' '}
            {startedFormat.format(Date.parse(server.startedAt))})
          </div>
        </div>
        <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
          {checks.map((check) => (
            <li key={check.id} className="rounded border border-line p-3">
              <div className="text-xs text-ink-subtle">{check.label}</div>
              <div className="text-xl font-semibold">{values[check.id]}</div>
              <StatusPill status={check.status} />
              <div className="text-xs text-ink-subtle">{limits[check.id]}</div>
            </li>
          ))}
        </ul>
        <div className="mt-4 grid grid-cols-2 gap-4 sm:grid-cols-4">
          <Figure label="Requests a minute" value={formatCount(traffic.requestsPerMinute)} />
          <Figure
            label="Response time p50 / p99"
            value={`${formatMs(traffic.responseMs.p50)} / ${formatMs(traffic.responseMs.p99)}`}
          />
          <Figure
            label="Client errors (4xx)"
            value={formatPercent(traffic.clientErrorRate)}
            hint="Wrong requests, expired logins: usually not a server problem"
          />
          <Figure
            label="Open connections"
            value={formatCount(server.connections)}
            hint={`${formatCount(traffic.rateLimitedLastHour)} requests or connections refused for going too fast in the last hour`}
          />
        </div>
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        <ChartCard
          title="Requests per minute, last hour"
          summary={`${formatCount(traffic.requestsPerMinute)} a minute now; peak ${formatCount(peak(minutes.map((m) => m.requests)))}.`}
          table={{
            columns: ['Minute', 'Requests', 'Server errors'],
            rows: traffic.perMinute.map((m) => [
              formatStep(Date.parse(m.at), 60),
              m.requests,
              m.serverErrors,
            ]),
          }}
        >
          <TimeSeriesChart
            label="Requests per minute over the last hour"
            data={minutes}
            stepSeconds={60}
            series={[{ key: 'requests', label: 'Requests', color: SERIES[1] }]}
          />
        </ChartCard>
        <ChartCard
          title={`Response time (p95), last ${RANGE_NAMES[range]}`}
          summary={
            live.length === 0
              ? 'Recorded every 5 minutes; the first points appear soon.'
              : `95% of requests answered within ${formatMs(traffic.responseMs.p95)} now.`
          }
          dimmed={dimmed}
          table={{
            columns: ['Time', 'p95'],
            rows: live.map((p) => [
              formatStep(p.t, 3600, true),
              p.p95Ms === null ? '—' : formatMs(p.p95Ms ?? null),
            ]),
          }}
        >
          <TimeSeriesChart
            label="Response time over time"
            data={live}
            stepSeconds={trends?.liveStepSeconds ?? 300}
            format={(v) => formatMs(v)}
            series={[{ key: 'p95Ms', label: 'p95', color: SERIES[1] }]}
          />
        </ChartCard>
      </div>
    </Section>
  );
}
