/** Sample Insights answers for tests (#101). */
import type { InsightsSummary, InsightsTrends } from './model.ts';

export function sampleSummary(overrides: Partial<InsightsSummary> = {}): InsightsSummary {
  return {
    generatedAt: '2026-12-21T12:00:00.000Z',
    players: {
      online: 7,
      onlineByClient: { website: 4, 'home-screen': 1, android: 2 },
      inGames: 4,
      accounts: { total: 1284, new24h: 3, new7d: 20, new30d: 75 },
      active: { last24h: 30, last7d: 90, last30d: 200 },
      returning7d: 41,
    },
    games: {
      live: 2,
      waiting: 1,
      inRematchWindow: 0,
      maxLiveGames: 500,
      startedSinceServerStart: 12,
      finishedSinceServerStart: 10,
      started: { last24h: 25, last7d: 140, last30d: 600 },
      results30d: { white: 300, black: 250, draw: 50 },
      endReasons30d: { checkmate: 280, resignation: 200, timeout: 80, draw_agreed: 40 },
      length30d: { averageMoves: 62, medianMoves: 58, averageMinutes: 9.5, medianMinutes: 8.2 },
      rematchRate30d: 0.18,
    },
    server: {
      version: '0.1.0',
      commit: 'abc1234def',
      nodeVersion: 'v22.11.0',
      startedAt: '2026-12-18T12:00:00.000Z',
      uptimeSeconds: 259_200,
      memory: { rssMb: 180, heapUsedMb: 90, heapTotalMb: 120 },
      eventLoopDelayMs: { p50: 10, p99: 20, max: 40 },
      database: { status: 'up', queryMs: 12 },
      connections: 9,
      traffic: {
        requestsPerMinute: 42,
        responseMs: { p50: 8, p95: 120, p99: 300 },
        clientErrorRate: 0.02,
        serverErrorRate: 0,
        rateLimitedLastHour: 1,
        requestsLastHourByClient: { website: 2000, 'home-screen': 300, android: 700 },
        perMinute: [
          { at: '2026-12-21T11:58:00.000Z', requests: 40, serverErrors: 0, p95: 110 },
          { at: '2026-12-21T11:59:00.000Z', requests: 44, serverErrors: 0, p95: 130 },
        ],
      },
    },
    apps: {
      requestsLastHourByClient: { website: 2000, 'home-screen': 300, android: 700 },
      androidVersions: [
        { version: '1.0.7', players: 6 },
        { version: '1.0.5', players: 3 },
        { version: '1.0.4', players: 1 },
      ],
      minAndroidVersion: null,
    },
    ...overrides,
  };
}

export function sampleTrends(overrides: Partial<InsightsTrends> = {}): InsightsTrends {
  const start = Date.parse('2026-12-20T12:00:00.000Z') / 1000;
  return {
    range: '24h',
    generatedAt: '2026-12-21T12:00:00.000Z',
    from: '2026-12-20T12:00:00.000Z',
    to: '2026-12-21T12:00:00.000Z',
    bucketSeconds: 3600,
    activity: Array.from({ length: 24 }, (_, i) => ({
      start: start + i * 3600,
      games: i % 3,
      signups: i === 5 ? 3 : 0,
      activePlayers: i % 4,
    })),
    previous: { games: 20, signups: 2 },
    live: [
      {
        at: '2026-12-21T11:50:00.000Z',
        onlinePlayers: 5,
        liveGames: 2,
        waitingGames: 1,
        connections: 8,
        requestsPerMinute: 40,
        p95Ms: 120,
        serverErrorRate: 0,
      },
      {
        at: '2026-12-21T11:55:00.000Z',
        onlinePlayers: 7,
        liveGames: 3,
        waitingGames: 0,
        connections: 9,
        requestsPerMinute: 44,
        p95Ms: 130,
        serverErrorRate: 0,
      },
    ],
    liveStepSeconds: 300,
    gamesByHour: { from: '2026-11-23T12:00:00.000Z', counts: Array(672).fill(0) },
    ...overrides,
  };
}
