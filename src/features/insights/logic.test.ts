import { describe, expect, it } from 'vitest';
import { busiestHours, heatGrid } from './charts/heat.ts';
import { playersBelow, activityPoints } from './derive.ts';
import {
  change,
  endReasonName,
  formatAgo,
  formatCount,
  formatDuration,
  formatMs,
  formatPercent,
  plural,
} from './format.ts';
import { healthChecks, overallStatus, statusOf } from './health.ts';
import { viewerUtcOffset } from './insightsApi.ts';
import { summarySchema, trendsSchema } from './model.ts';
import { sampleSummary, sampleTrends } from './testData.ts';

describe('formatting', () => {
  it('counts in full under 10,000, compact above', () => {
    expect(formatCount(1284)).toBe('1,284');
    expect(formatCount(12_900)).toBe('12.9K');
    expect(formatCount(4_200_000)).toBe('4.2M');
  });

  it('percentages, times and durations', () => {
    expect(formatPercent(0.042)).toBe('4.2%');
    expect(formatPercent(0.25, 0)).toBe('25%');
    expect(formatPercent(0.0004)).toBe('<0.1%');
    expect(formatPercent(null)).toBe('—');
    expect(formatMs(4.25)).toBe('4.3 ms');
    expect(formatMs(120)).toBe('120 ms');
    expect(formatMs(1530)).toBe('1.53 s');
    expect(formatMs(null)).toBe('—');
    expect(formatDuration(259_200 + 4 * 3600)).toBe('3 d 4 h');
    expect(formatDuration(5 * 3600 + 12 * 60)).toBe('5 h 12 m');
    expect(formatDuration(42)).toBe('42 s');
    expect(formatAgo(2000)).toBe('just now');
    expect(formatAgo(12_000)).toBe('12 s ago');
    expect(formatAgo(5 * 60_000)).toBe('5 min ago');
    expect(plural(1, 'player')).toBe('1 player');
    expect(plural(3, 'player')).toBe('3 players');
  });

  it('compares with the previous period', () => {
    expect(change(25, 20, '24h')).toMatchObject({
      direction: 'up',
      label: '+25% vs previous 24 h',
    });
    expect(change(15, 20, '7d')).toMatchObject({
      direction: 'down',
      label: '−25% vs previous 7 days',
    });
    expect(change(0, 0, '30d')).toMatchObject({ direction: 'flat', ratio: null });
    expect(change(4, 0, '24h')).toMatchObject({ direction: 'up', ratio: null });
  });
});

describe('health', () => {
  it('turns numbers into good / warning / critical', () => {
    expect(statusOf(100, [300, 1000])).toBe('good');
    expect(statusOf(300, [300, 1000])).toBe('warning');
    expect(statusOf(1000, [300, 1000])).toBe('critical');
    expect(statusOf(null, [300, 1000])).toBe('unknown');
  });

  it('a down database makes the server critical; missing traffic does not', () => {
    const server = sampleSummary().server;
    expect(overallStatus(healthChecks(server))).toBe('good');
    const down = { ...server, database: { status: 'down' as const, queryMs: null } };
    expect(overallStatus(healthChecks(down))).toBe('critical');
    const quiet = {
      ...server,
      traffic: {
        ...server.traffic,
        responseMs: { p50: null, p95: null, p99: null },
        serverErrorRate: null,
      },
    };
    expect(overallStatus(healthChecks(quiet))).toBe('good');
  });
});

describe('derived numbers', () => {
  it('who a minimum Android version would ask to update', () => {
    const versions = sampleSummary().apps.androidVersions;
    expect(playersBelow(versions, '1.0.5')).toEqual({ players: 1, share: 0.1 });
    expect(playersBelow(versions, '1.0.10')).toEqual({ players: 10, share: 1 });
    expect(playersBelow([], '1.0.5')).toEqual({ players: 0, share: null });
  });

  it('activity steps become chart points in milliseconds', () => {
    const points = activityPoints(sampleTrends());
    expect(points).toHaveLength(24);
    expect(points[0]!.t).toBe(Date.parse('2026-12-20T12:00:00.000Z'));
  });

  it('the heatmap adds the hours up by local weekday and hour', () => {
    const from = new Date(2026, 11, 14, 0, 0, 0); // a Monday, local midnight
    const counts = Array<number>(672).fill(0);
    counts[0] = 2; // Monday 00:00
    counts[24 * 6 + 19] = 5; // Sunday 19:00
    counts[24 * 7 + 19] = 1; // the next Monday 19:00
    const grid = heatGrid({ from: from.toISOString(), counts });
    expect(grid[0]![0]).toBe(2);
    expect(grid[6]![19]).toBe(5);
    expect(grid[0]![19]).toBe(1);
    expect(busiestHours(grid).map((h) => h.label)).toEqual(['Sun 19:00', 'Mon 00:00', 'Mon 19:00']);
  });

  it('the offset sent is the minutes ahead of UTC, in whole quarters of an hour', () => {
    const at = (timezoneOffset: number) => ({ getTimezoneOffset: () => timezoneOffset });
    expect(viewerUtcOffset(at(0))).toBe(0); // UTC: 0, not -0
    expect(viewerUtcOffset(at(-330))).toBe(330); // India
    expect(viewerUtcOffset(at(300))).toBe(-300); // New York in winter
    expect(viewerUtcOffset(at(-345))).toBe(345); // Nepal
    expect(viewerUtcOffset(at(-900))).toBe(840); // clamped
    expect(Math.abs(viewerUtcOffset() % 15)).toBe(0); // this machine
  });
});

describe('schemas', () => {
  it('accept the sample answers', () => {
    expect(summarySchema.safeParse(sampleSummary()).success).toBe(true);
    expect(trendsSchema.safeParse(sampleTrends()).success).toBe(true);
  });

  it('accept the aborted ending of games against the computer (backend #61)', () => {
    const summary = sampleSummary();
    summary.games.endReasons30d = { checkmate: 3, aborted: 2 };

    const parsed = summarySchema.parse(summary);

    expect(parsed.games.endReasons30d).toEqual({ checkmate: 3, aborted: 2 });
    expect(endReasonName('aborted')).toBe('Aborted (no result)');
  });

  it('leave out an ending they do not know yet, instead of failing the whole summary', () => {
    const summary = sampleSummary();
    (summary.games.endReasons30d as Record<string, number>) = { checkmate: 3, coin_toss: 1 };

    const parsed = summarySchema.safeParse(summary);

    expect(parsed.success).toBe(true);
    expect(parsed.data?.games.endReasons30d).toEqual({ checkmate: 3 });
  });

  it('still refuse a count that is not a whole number of games', () => {
    const summary = sampleSummary();
    (summary.games.endReasons30d as Record<string, number>) = { checkmate: -1 };

    expect(summarySchema.safeParse(summary).success).toBe(false);
  });
});
