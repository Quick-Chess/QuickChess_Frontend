/** The headline row (#101): online, live games, games and accounts in the range, server. */
import { StatusPill } from '../../../shared/charts/StatusPill.tsx';
import { activityPoints, sum } from '../derive.ts';
import { change, formatCount, formatDuration, formatMs, RANGE_NAMES } from '../format.ts';
import { healthChecks, overallStatus } from '../health.ts';
import type { InsightsSummary, InsightsTrends, Range } from '../model.ts';
import { StatCard } from '../../../shared/charts/StatCard.tsx';

export function Headline({
  summary,
  trends,
  range,
}: {
  summary: InsightsSummary;
  trends?: InsightsTrends;
  range: Range;
}) {
  const activity = trends ? activityPoints(trends) : [];
  const games = sum(activity.map((p) => p.games ?? 0));
  const signups = sum(activity.map((p) => p.signups ?? 0));
  const status = overallStatus(healthChecks(summary.server));
  return (
    <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-5">
      <StatCard
        label="Players online"
        value={formatCount(summary.players.online)}
        detail={`${formatCount(summary.players.inGames)} in a game`}
        trend={trends?.live.map((p) => p.onlinePlayers)}
      />
      <StatCard
        label="Live games"
        value={formatCount(summary.games.live)}
        detail={`${formatCount(summary.games.waiting)} waiting for a player`}
        trend={trends?.live.map((p) => p.liveGames)}
      />
      <StatCard
        label={`Games, last ${RANGE_NAMES[range]}`}
        value={trends ? formatCount(games) : '—'}
        change={trends && change(games, trends.previous.games, range)}
        trend={activity.map((p) => p.games ?? 0)}
      />
      <StatCard
        label="Accounts"
        value={formatCount(summary.players.accounts.total)}
        detail={trends ? `+${formatCount(signups)} new in ${RANGE_NAMES[range]}` : undefined}
        change={trends && change(signups, trends.previous.signups, range)}
        trend={activity.map((p) => p.signups ?? 0)}
      />
      <StatCard
        label="Server"
        value={<StatusPill status={status} />}
        detail={`Up ${formatDuration(summary.server.uptimeSeconds)} · p95 ${formatMs(summary.server.traffic.responseMs.p95)}`}
      />
    </div>
  );
}
