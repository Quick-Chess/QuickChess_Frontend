/**
 * The Insights answers from the backend (GitHub issue #106): GET /insights/summary and
 * GET /insights/trends. Counts, shares and timings only. Copied by hand from the backend's
 * services/insights/insights.service.ts (until FE #39).
 */
import { z } from 'zod';

const count = z.number().int().nonnegative();
const share = z.number().min(0).max(1);
const ms = z.number().nonnegative();

export const CLIENTS = ['website', 'home-screen', 'android'] as const;
export type Client = (typeof CLIENTS)[number];
const byClient = z.object({ website: count, 'home-screen': count, android: count });

export const END_REASONS = [
  'checkmate',
  'resignation',
  'timeout',
  'no_first_move',
  'disconnected',
  'stalemate',
  'insufficient_material',
  'threefold_repetition',
  'fifty_move_rule',
  'draw_agreed',
  /** A game against the computer that ended without a result (backend #61). */
  'aborted',
] as const;
export type EndReason = (typeof END_REASONS)[number];

const isEndReason = (reason: string): reason is EndReason =>
  (END_REASONS as readonly string[]).includes(reason);

/**
 * How the games of the last 30 days ended. An ending this page doesn't know yet (the backend
 * added one) is left out, instead of failing the whole page.
 */
const endReasonCounts = z
  .record(z.string(), count)
  .transform((counts): Partial<Record<EndReason, number>> =>
    Object.fromEntries(Object.entries(counts).filter(([reason]) => isEndReason(reason))),
  );

const periodCounts = z.object({ last24h: count, last7d: count, last30d: count });

export const summarySchema = z.object({
  generatedAt: z.string(),
  players: z.object({
    online: count,
    onlineByClient: byClient,
    inGames: count,
    accounts: z.object({ total: count, new24h: count, new7d: count, new30d: count }),
    active: periodCounts,
    returning7d: count,
  }),
  games: z.object({
    live: count,
    waiting: count,
    inRematchWindow: count,
    maxLiveGames: count,
    startedSinceServerStart: count,
    finishedSinceServerStart: count,
    started: periodCounts,
    results30d: z.object({ white: count, black: count, draw: count }),
    endReasons30d: endReasonCounts,
    length30d: z
      .object({ averageMoves: ms, medianMoves: ms, averageMinutes: ms, medianMinutes: ms })
      .nullable(),
    rematchRate30d: share.nullable(),
  }),
  server: z.object({
    version: z.string(),
    commit: z.string().nullable(),
    nodeVersion: z.string(),
    startedAt: z.string(),
    uptimeSeconds: count,
    memory: z.object({ rssMb: ms, heapUsedMb: ms, heapTotalMb: ms }),
    eventLoopDelayMs: z.object({ p50: ms, p99: ms, max: ms }),
    database: z.object({ status: z.enum(['up', 'down']), queryMs: ms.nullable() }),
    connections: count,
    traffic: z.object({
      requestsPerMinute: ms,
      responseMs: z.object({ p50: ms.nullable(), p95: ms.nullable(), p99: ms.nullable() }),
      clientErrorRate: share.nullable(),
      serverErrorRate: share.nullable(),
      rateLimitedLastHour: count,
      requestsLastHourByClient: byClient,
      perMinute: z.array(
        z.object({ at: z.string(), requests: count, serverErrors: count, p95: ms.nullable() }),
      ),
    }),
  }),
  apps: z.object({
    requestsLastHourByClient: byClient,
    androidVersions: z.array(z.object({ version: z.string(), players: count })),
    minAndroidVersion: z.string().nullable(),
  }),
});
export type InsightsSummary = z.infer<typeof summarySchema>;

export const RANGES = ['24h', '7d', '30d'] as const;
export type Range = (typeof RANGES)[number];

export const trendsSchema = z.object({
  range: z.enum(RANGES),
  generatedAt: z.string(),
  from: z.string(),
  to: z.string(),
  bucketSeconds: z.number().int().positive(),
  activity: z.array(
    z.object({ start: z.number(), games: count, signups: count, activePlayers: count }),
  ),
  previous: z.object({ games: count, signups: count }),
  live: z.array(
    z.object({
      at: z.string(),
      onlinePlayers: ms,
      liveGames: ms,
      waitingGames: ms,
      connections: ms,
      requestsPerMinute: ms,
      p95Ms: ms.nullable(),
      serverErrorRate: share.nullable(),
    }),
  ),
  liveStepSeconds: z.number().int().positive(),
  gamesByHour: z.object({ from: z.string(), counts: z.array(count) }),
});
export type InsightsTrends = z.infer<typeof trendsSchema>;
