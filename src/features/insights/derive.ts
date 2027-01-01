/** Numbers the page computes from the answers (#101): pure, so they are tested alone. */
import { compareVersions } from '../../shared/lib/versions.ts';
import type { Point } from '../../shared/charts/TimeSeriesChart.tsx';
import type { InsightsTrends } from './model.ts';

/** activity → chart points (ms). */
export function activityPoints(trends: InsightsTrends): Point[] {
  return trends.activity.map((b) => ({
    t: b.start * 1000,
    games: b.games,
    signups: b.signups,
    activePlayers: b.activePlayers,
  }));
}

/** The 5-minute snapshots → chart points. */
export function livePoints(trends: InsightsTrends): Point[] {
  return trends.live.map((p) => ({
    t: Date.parse(p.at),
    onlinePlayers: p.onlinePlayers,
    liveGames: p.liveGames,
    waitingGames: p.waitingGames,
    connections: p.connections,
    requestsPerMinute: p.requestsPerMinute,
    p95Ms: p.p95Ms,
  }));
}

export function sum(values: number[]): number {
  return values.reduce((total, v) => total + v, 0);
}

export function peak(values: number[]): number {
  return values.length === 0 ? 0 : Math.max(...values);
}

/**
 * "What if the minimum Android version were X": players seen in the last 7 days with an older
 * app, who would be asked to update.
 */
export function playersBelow(
  versions: { version: string; players: number }[],
  minimum: string,
): { players: number; share: number | null } {
  const total = sum(versions.map((v) => v.players));
  const below = sum(
    versions.filter((v) => compareVersions(v.version, minimum) < 0).map((v) => v.players),
  );
  return { players: below, share: total === 0 ? null : below / total };
}
