/** Sample admin API answers for the admin area's tests (#153), shaped like the backend's. */
import type { AdminLive, AdminUser, LogEntry } from '../../entities/admin/index.ts';
import { ALICE_USER, errorBody, type FakeResponse, type SentRequest } from '../../test/helpers.tsx';

export const ADMIN_SESSION = { username: 'chief', role: 'admin' };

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
};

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
 * The backend as an admin (chief) sees it: GET /me, /admin/session and /admin/live; `more`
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
