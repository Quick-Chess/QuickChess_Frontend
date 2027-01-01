/** Players (#101): active players, returning players, sign-ups, online over time. */
import { ChartCard } from '../../../shared/charts/ChartCard.tsx';
import { SERIES } from '../../../shared/charts/palette.ts';
import { TimeSeriesChart } from '../../../shared/charts/TimeSeriesChart.tsx';
import { activityPoints, livePoints, peak, sum } from '../derive.ts';
import { formatCount, formatPercent, formatStep, RANGE_NAMES } from '../format.ts';
import type { InsightsSummary, InsightsTrends, Range } from '../model.ts';
import { Section } from '../../../shared/charts/Section.tsx';
import { Figure } from '../../../shared/charts/StatCard.tsx';

export function PlayersSection({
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
  const { active, returning7d } = summary.players;
  const stickiness = active.last30d === 0 ? null : active.last24h / active.last30d;
  const activity = trends ? activityPoints(trends) : [];
  const live = trends ? livePoints(trends) : [];
  const step = trends?.bucketSeconds ?? 3600;
  return (
    <Section title="Players">
      <div className="grid grid-cols-2 gap-4 rounded-card border border-line bg-sunken/40 p-4 sm:grid-cols-5">
        <Figure
          label="Active today"
          value={formatCount(active.last24h)}
          hint="Played a game in the last 24 hours"
        />
        <Figure label="Active, 7 days" value={formatCount(active.last7d)} />
        <Figure label="Active, 30 days" value={formatCount(active.last30d)} />
        <Figure
          label="Returning, 7 days"
          value={formatCount(returning7d)}
          hint="Played in the last 7 days and also before"
        />
        <Figure
          label="Daily / monthly active"
          value={formatPercent(stickiness, 0)}
          hint="How many of the month's players play on a given day"
        />
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        <ChartCard
          title={`Sign-ups and active players, last ${RANGE_NAMES[range]}`}
          summary={`${formatCount(sum(activity.map((p) => p.signups ?? 0)))} sign-ups; at most ${formatCount(peak(activity.map((p) => p.activePlayers ?? 0)))} players active in one ${step >= 86_400 ? 'day' : 'hour'}.`}
          dimmed={dimmed}
          table={{
            columns: ['Time', 'Sign-ups', 'Active players'],
            rows: activity.map((p) => [
              formatStep(p.t, step, true),
              p.signups ?? 0,
              p.activePlayers ?? 0,
            ]),
          }}
        >
          <TimeSeriesChart
            label="Sign-ups and active players over time"
            data={activity}
            stepSeconds={step}
            series={[
              { key: 'activePlayers', label: 'Active players', color: SERIES[0] },
              { key: 'signups', label: 'Sign-ups', color: SERIES[1] },
            ]}
          />
        </ChartCard>
        <ChartCard
          title={`Players online, last ${RANGE_NAMES[range]}`}
          summary={
            live.length === 0
              ? 'Recorded every 5 minutes; the first points appear soon.'
              : `Peak ${formatCount(peak(live.map((p) => p.onlinePlayers ?? 0)))} online; ${formatCount(summary.players.online)} now.`
          }
          dimmed={dimmed}
          table={{
            columns: ['Time', 'Online'],
            rows: live.map((p) => [formatStep(p.t, 3600, true), p.onlinePlayers ?? 0]),
          }}
        >
          <TimeSeriesChart
            label="Players online over time"
            data={live}
            stepSeconds={trends?.liveStepSeconds ?? 300}
            series={[{ key: 'onlinePlayers', label: 'Online', color: SERIES[0] }]}
          />
        </ChartCard>
      </div>
    </Section>
  );
}
