/**
 * The admin API's answers (GitHub issue #153, backend Quick-Chess/QuickChess_Backend#133), as zod
 * schemas; the types come from them. Mirrors the backend's admin.controller.ts,
 * logs-dashboard.service.ts, logs.repository.ts and admin-users.service.ts.
 */
import { z } from 'zod';
import { isoDateSchema } from '../../player/index.ts';

// ── Who is asking ────────────────────────────────────────────────────────────

/** GET /admin/session: 200 for an admin; 401 ADMIN_LOGIN_REQUIRED or 403 NOT_AN_ADMIN otherwise. */
export const adminSessionSchema = z.object({ username: z.string(), role: z.string() });
export type AdminSession = z.infer<typeof adminSessionSchema>;

// ── Live numbers ─────────────────────────────────────────────────────────────

/**
 * GET /admin/live → bots (#175; backend #95, #234, #235): the engine, the bot games being played,
 * and the bot games started in the last 24 hours (the saved ones plus those being played now, so
 * a restart doesn't reset them).
 */
export const botLiveSchema = z.object({
  /** BOT_GAMES_ENABLED: false → the state reads "Off". */
  enabled: z.boolean(),
  engine: z.object({
    state: z.enum(['ready', 'degraded', 'unavailable']),
    reason: z.string().nullable(),
    kind: z.string(),
    /** e.g. "Stockfish 17"; null until a process has started. */
    version: z.string().nullable(),
    /** The pool: processes allowed, started, and busy searching. */
    size: z.number(),
    started: z.number(),
    busy: z.number(),
    /** Bot moves waiting for a free process. */
    queued: z.number(),
    restartsLastMinute: z.number(),
    restartsLast24h: z.number(),
  }),
  games: z.object({
    active: z.number(),
    /** Creating a bot game is refused (BOT_BUSY) once `active` reaches it. */
    maxBotGames: z.number(),
    /** Bot moves being searched right now. */
    searching: z.number(),
  }),
  last24h: z.object({
    started: z.number(),
    /** By level, "1"–"8", or "custom" (a chosen Elo). */
    startedByLevel: z.record(z.string(), z.number()),
    /** By character id, or "none" (a game without a character). */
    startedByCharacter: z.record(z.string(), z.number()),
    /** One count: the cause isn't saved (the logs say why). */
    aborted: z.number(),
  }),
});
export type BotLive = z.infer<typeof botLiveSchema>;

/** The keys of startedByLevel / startedByCharacter for a custom Elo and for no character. */
export const CUSTOM_LEVEL_KEY = 'custom';
export const NO_CHARACTER_KEY = 'none';

/** GET /admin/live: this server's memory right now. */
export const adminLiveSchema = z.object({
  serverStartedAt: isoDateSchema,
  games: z.object({
    waiting: z.number(),
    active: z.number(),
    publicGames: z.number(),
    maxLiveGames: z.number(),
    startedSinceServerStart: z.number(),
    finishedSinceServerStart: z.number(),
  }),
  /** Players with a game page open, and their connections (a player may have several tabs). */
  playersInGames: z.object({ players: z.number(), connections: z.number() }),
  spectators: z.number(),
  bots: botLiveSchema,
});
export type AdminLive = z.infer<typeof adminLiveSchema>;

// ── Bot games over days ─────────────────────────────────────────────────────

export const BOT_STATS_RANGES = ['7d', '30d'] as const;
export type BotStatsRange = (typeof BOT_STATS_RANGES)[number];

/** A share (0–1) or an average; null without games. */
const rateSchema = z.number().nullable();

/** The counts of a group of bot games, and what follows from them (#175; backend #95). */
export const botGroupStatsSchema = z.object({
  games: z.number(),
  aborted: z.number(),
  playerWins: z.number(),
  botWins: z.number(),
  draws: z.number(),
  hintsUsed: z.number(),
  takebacks: z.number(),
  /** Games marked Assisted (a hint or a takeback was used). */
  assisted: z.number(),
  /** Games that ended with a result (not aborted) / games. */
  completionRate: rateSchema,
  abortRate: rateSchema,
  averageHints: rateSchema,
  averageTakebacks: rateSchema,
  assistedShare: rateSchema,
});
export type BotGroupStats = z.infer<typeof botGroupStatsSchema>;

export const botOpponentStatsSchema = botGroupStatsSchema.extend({
  /** null: a game without a named character (before backend #141). */
  characterId: z.string().nullable(),
  /** null: a custom Elo. */
  level: z.number().int().nullable(),
});
export type BotOpponentStats = z.infer<typeof botOpponentStatsSchema>;

/** GET /admin/bots?range=7d|30d&utcOffset: the saved bot games over the range. */
export const botStatsSchema = z.object({
  range: z.enum(BOT_STATS_RANGES),
  from: isoDateSchema,
  totals: botGroupStatsSchema,
  /** Most played first. */
  byOpponent: z.array(botOpponentStatsSchema),
  /** Games started per day; `start` = the day's start on the viewer's clock (Unix seconds). Days without games are left out. */
  perDay: z.array(z.object({ start: z.number(), games: z.number() })),
});
export type BotStats = z.infer<typeof botStatsSchema>;

// ── Logs ─────────────────────────────────────────────────────────────────────

export const LOG_RANGES = ['1h', '24h', '7d', '30d'] as const;
export type LogRange = (typeof LOG_RANGES)[number];

export const LOG_LEVELS = ['info', 'warn', 'error'] as const;
/** The level filter; 'error' includes fatal. */
export type LogLevelFilter = (typeof LOG_LEVELS)[number];

export interface LogFilters {
  range: LogRange;
  level?: LogLevelFilter;
  service?: string;
  search?: string;
}

/**
 * A time the database computed (e.g. the latest of a group) arrives in Postgres's own text,
 * "2026-12-31 10:00:00.123+00", not as ISO: turned into ISO here, so the rest of the app reads
 * one format.
 */
const databaseTimeSchema = z
  .string()
  .transform((value) => value.replace(' ', 'T').replace(/([+-]\d\d)$/, '$1:00'))
  .pipe(isoDateSchema);

const detailsMapSchema = z.record(z.string(), z.unknown());

/** One saved log entry: its time, and everything else about it in `details`. */
export const logEntrySchema = z.object({
  id: z.number(),
  loggedAt: isoDateSchema,
  details: z.object({
    level: z.enum(['info', 'warn', 'error', 'fatal']),
    service: z.string(),
    message: z.string(),
    /** Who and what it was about: requestId, userId, username, gameId, … */
    context: detailsMapSchema,
    data: detailsMapSchema,
  }),
});
export type LogEntry = z.infer<typeof logEntrySchema>;

/** GET /admin/logs: newest first; `hasMore` → ask again with `before` = the last entry's id. */
export const logPageSchema = z.object({
  entries: z.array(logEntrySchema),
  hasMore: z.boolean(),
});
export type LogPage = z.infer<typeof logPageSchema>;

const logTotalsSchema = z.object({
  entries: z.number(),
  warnings: z.number(),
  errors: z.number(),
  requests: z.number(),
  /** The response time 95% of requests stayed under, in ms; null without requests. */
  p95: z.number().nullable(),
  /** Signed-in players seen in the entries. */
  players: z.number(),
});
export type LogTotals = z.infer<typeof logTotalsSchema>;

/** GET /admin/logs/summary: the numbers and charts for the filters. */
export const logSummarySchema = z.object({
  /** The length of one timeline step. */
  bucketSeconds: z.number(),
  totals: logTotalsSchema,
  /** The period of the same length just before, for the change. */
  previousTotals: logTotalsSchema,
  /** Every step of the range, empty ones included, oldest first. */
  timeline: z.array(
    z.object({
      time: isoDateSchema,
      info: z.number(),
      warn: z.number(),
      error: z.number(),
      p50: z.number().nullable(),
      p95: z.number().nullable(),
    }),
  ),
  /** Every service with entries, most first (also when one is selected). */
  services: z.array(
    z.object({
      service: z.string(),
      total: z.number(),
      warnings: z.number(),
      errors: z.number(),
    }),
  ),
  /** The most frequent warnings and errors: errors first, then by count (8 at most). */
  problems: z.array(
    z.object({
      level: z.string(),
      service: z.string(),
      message: z.string(),
      code: z.string().nullable(),
      total: z.number(),
      lastTime: databaseTimeSchema,
    }),
  ),
  /** The most used endpoints (8 at most); a game id is ":id". */
  endpoints: z.array(
    z.object({
      method: z.string(),
      endpoint: z.string(),
      total: z.number(),
      failed: z.number(),
      p95: z.number().nullable(),
    }),
  ),
});
export type LogSummary = z.infer<typeof logSummarySchema>;

// ── Users ────────────────────────────────────────────────────────────────────

/** An account as the admin sees it: no id, no password, no session. */
export const adminUserSchema = z.object({
  username: z.string(),
  email: z.string(),
  role: z.string(),
  banned: z.boolean(),
  /** Shown to the player when they try to sign in. */
  banReason: z.string().nullable(),
  /** null: until an admin lifts it (or not banned). */
  banExpires: isoDateSchema.nullable(),
  createdAt: isoDateSchema,
});
export type AdminUser = z.infer<typeof adminUserSchema>;

/** GET /admin/users: newest accounts first. */
export const adminUserListSchema = z.object({
  users: z.array(adminUserSchema),
  total: z.number(),
  page: z.number(),
  pageSize: z.number(),
});
export type AdminUserList = z.infer<typeof adminUserListSchema>;

/** POST /admin/users/:username/ban and …/unban. */
export const adminUserResultSchema = z.object({ user: adminUserSchema });

/** The ban request: `days` missing = until an admin lifts it. */
export interface BanRequest {
  reason: string;
  days?: number;
}

export const ADMIN_ROLE = 'admin';
