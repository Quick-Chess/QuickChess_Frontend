/** Sample admin API answers for the admin area's tests (#153), shaped like the backend's. */
import type {
  AdminLive,
  AdminUser,
  BotGroupStats,
  BotLive,
  BotStats,
  LogEntry,
} from '../../entities/admin/index.ts';
import { ALICE_USER, errorBody, type FakeResponse, type SentRequest } from '../../test/helpers.tsx';

export const ADMIN_SESSION = { username: 'chief', role: 'admin' };

/** GET /admin/live → bots: a ready engine, 2 of 4 processes busy, games by level and character. */
export const BOTS_LIVE: BotLive = {
  enabled: true,
  engine: {
    state: 'ready',
    reason: null,
    kind: 'stockfish',
    version: 'Stockfish 17',
    size: 4,
    started: 3,
    busy: 2,
    queued: 1,
    restartsLastMinute: 0,
    restartsLast24h: 2,
  },
  games: { active: 6, maxBotGames: 50, searching: 2 },
  last24h: {
    started: 40,
    startedByLevel: { '8': 5, '1': 10, custom: 3, '3': 22 },
    startedByCharacter: { vera: 25, pip: 12, none: 3 },
    aborted: 4,
  },
};

export const LIVE: AdminLive = {
  serverStartedAt: '2026-12-30T10:00:00.000Z',
  games: {
    waiting: 3,
    active: 12,
    publicGames: 4,
    maxLiveGames: 500,
    startedSinceServerStart: 240,
    finishedSinceServerStart: 225,
  },
  playersInGames: { players: 27, connections: 30 },
  spectators: 5,
  bots: BOTS_LIVE,
};

/** GET /bots: only what the admin's names need (the characters). */
export const BOT_CATALOG = {
  enabled: true,
  engine: { name: 'Stockfish 17' },
  levels: [],
  characters: [
    {
      id: 'pip',
      name: 'Pip',
      level: 1,
      approxElo: 800,
      style: 'playful',
      tagline: '',
      bio: '',
      avatarKey: 'pip',
    },
    {
      id: 'vera',
      name: 'Vera',
      level: 3,
      approxElo: 1300,
      style: 'solid',
      tagline: '',
      bio: '',
      avatarKey: 'vera',
    },
  ],
  custom: null,
  timeControls: [{ initialMs: 600_000, incrementMs: 0 }],
  hintsPerGame: 3,
};

function group(overrides: Partial<BotGroupStats>): BotGroupStats {
  return {
    games: 0,
    aborted: 0,
    playerWins: 0,
    botWins: 0,
    draws: 0,
    hintsUsed: 0,
    takebacks: 0,
    assisted: 0,
    completionRate: null,
    abortRate: null,
    averageHints: null,
    averageTakebacks: null,
    assistedShare: null,
    ...overrides,
  };
}

/** GET /admin/bots over 7 days: Vera (level 3) most, then a custom-Elo game without a character. */
export function botStats(overrides: Partial<BotStats> = {}): BotStats {
  const vera = group({
    games: 30,
    aborted: 3,
    playerWins: 10,
    botWins: 15,
    draws: 2,
    hintsUsed: 45,
    takebacks: 12,
    assisted: 18,
    completionRate: 0.9,
    abortRate: 0.1,
    averageHints: 1.5,
    averageTakebacks: 0.4,
    assistedShare: 0.6,
  });
  const custom = group({
    games: 10,
    aborted: 1,
    playerWins: 2,
    botWins: 7,
    hintsUsed: 0,
    takebacks: 3,
    assisted: 3,
    completionRate: 0.9,
    abortRate: 0.1,
    averageHints: 0,
    averageTakebacks: 0.3,
    assistedShare: 0.3,
  });
  return {
    range: '7d',
    from: new Date(Date.now() - 7 * 86_400_000).toISOString(),
    totals: group({
      games: 40,
      aborted: 4,
      playerWins: 12,
      botWins: 22,
      draws: 2,
      hintsUsed: 45,
      takebacks: 15,
      assisted: 21,
      completionRate: 0.9,
      abortRate: 0.1,
      averageHints: 1.125,
      averageTakebacks: 0.375,
      assistedShare: 0.525,
    }),
    byOpponent: [
      { ...vera, characterId: 'vera', level: 3 },
      { ...custom, characterId: null, level: null },
    ],
    // Today, as a UTC day (the tests never read which day).
    perDay: [{ start: Math.floor(Date.now() / 86_400_000) * 86_400, games: 40 }],
    ...overrides,
  };
}

/** No bot games in the range: the nullable numbers are null. */
export const NO_BOT_GAMES: Partial<BotStats> = { totals: group({}), byOpponent: [], perDay: [] };

const TOTALS = { entries: 1200, warnings: 14, errors: 3, requests: 900, p95: 42, players: 31 };

/** 24 hourly steps: 10 info entries each, 2 errors in the last one. */
export function logSummary(overrides: Record<string, unknown> = {}) {
  const start = Date.parse('2026-12-31T00:00:00.000Z');
  return {
    bucketSeconds: 3600,
    totals: TOTALS,
    previousTotals: { ...TOTALS, entries: 1000, errors: 0, p95: 40 },
    timeline: Array.from({ length: 24 }, (_, i) => ({
      time: new Date(start + i * 3_600_000).toISOString(),
      bucket: i,
      info: 10,
      warn: 0,
      error: i === 23 ? 2 : 0,
      p50: 12,
      p95: 40,
    })),
    services: [
      { service: 'http', total: 900, warnings: 10, errors: 1 },
      { service: 'games', total: 300, warnings: 4, errors: 2 },
    ],
    problems: [
      {
        level: 'error',
        service: 'games',
        message: 'move failed',
        code: 'INTERNAL_ERROR',
        total: 2,
        // Postgres's own text for a computed time, not ISO.
        lastTime: '2026-12-31 23:10:00.123+00',
      },
    ],
    endpoints: [{ method: 'POST', endpoint: '/games/:id', total: 120, failed: 6, p95: 55 }],
    ...overrides,
  };
}

export function logEntry(id: number, overrides: Partial<LogEntry['details']> = {}): LogEntry {
  return {
    id,
    loggedAt: new Date(Date.parse('2026-12-31T12:00:00.000Z') - id * 1000).toISOString(),
    details: {
      level: 'info',
      service: 'http',
      message: 'request completed',
      context: { requestId: `req-${id}`, userId: 'u1', username: 'alice' },
      data: { method: 'POST', url: '/games', status: 201, durationMs: 12 },
      ...overrides,
    },
  };
}

export function adminUser(overrides: Partial<AdminUser> = {}): AdminUser {
  return {
    username: 'alice',
    email: 'alice@example.com',
    role: 'user',
    banned: false,
    banReason: null,
    banExpires: null,
    createdAt: '2026-06-01T00:00:00.000Z',
    ...overrides,
  };
}

/**
 * The backend as an admin (chief) sees it: GET /me, /admin/session, /admin/live, /admin/bots,
 * the logs, the users and the bot catalogue (/bots); `more`
 * answers anything else first.
 */
export function adminBackend(more?: (request: SentRequest) => FakeResponse | undefined) {
  return (request: SentRequest): FakeResponse | undefined => {
    const answer = more?.(request);
    if (answer) return answer;
    const path = request.path.split('?')[0];
    if (path === '/me')
      return { status: 200, body: { user: { ...ALICE_USER, username: 'chief' } } };
    if (path === '/me/game') return { status: 200, body: null };
    if (path === '/admin/session') return { status: 200, body: ADMIN_SESSION };
    if (path === '/admin/live') return { status: 200, body: LIVE };
    if (path === '/admin/bots') return { status: 200, body: botStats() };
    if (path === '/bots') return { status: 200, body: BOT_CATALOG };
    if (path === '/admin/logs/summary') return { status: 200, body: logSummary() };
    if (path === '/admin/logs') return { status: 200, body: { entries: [], hasMore: false } };
    if (path === '/admin/users') {
      return {
        status: 200,
        body: {
          users: [adminUser(), adminUser({ username: 'chief', role: 'admin' })],
          total: 2,
          page: 1,
          pageSize: 20,
        },
      };
    }
    return undefined;
  };
}

export const NOT_AN_ADMIN: FakeResponse = {
  status: 403,
  body: errorBody('NOT_AN_ADMIN', 'This account is not an admin'),
};
