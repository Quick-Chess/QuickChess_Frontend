/**
 * The admin API (GitHub issue #153, backend Quick-Chess/QuickChess_Backend#133). Every route
 * answers 401 ADMIN_LOGIN_REQUIRED without a session and 403 NOT_AN_ADMIN for a player; every
 * answer is checked against its schema.
 */
import { apiClient } from '../../../shared/api/instance.ts';
import { viewerUtcOffset } from '../../../shared/lib/utcOffset.ts';
import {
  adminLiveSchema,
  adminSessionSchema,
  adminUserListSchema,
  adminUserResultSchema,
  botStatsSchema,
  logPageSchema,
  logSummarySchema,
  type AdminLive,
  type AdminSession,
  type AdminUser,
  type AdminUserList,
  type BanRequest,
  type BotStats,
  type BotStatsRange,
  type LogFilters,
  type LogPage,
  type LogSummary,
} from '../model/admin.ts';

/** Entries per page of the log list ("Load older" asks for the next). */
export const LOG_PAGE_SIZE = 50;
/** Accounts per page of the user list. */
export const USER_PAGE_SIZE = 20;

const part = (value: string) => encodeURIComponent(value);

/** The log filters as a query string; `utcOffset` so a day starts at the admin's midnight. */
function logQuery(filters: LogFilters, utcOffset: number): URLSearchParams {
  const query = new URLSearchParams({ range: filters.range, utcOffset: String(utcOffset) });
  if (filters.level) query.set('level', filters.level);
  if (filters.service) query.set('service', filters.service);
  if (filters.search) query.set('search', filters.search);
  return query;
}

export const adminApi = {
  /** Who is asking: 200 for an admin (the Admin link, the admin area). */
  session(): Promise<AdminSession> {
    return apiClient.get('/admin/session', { schema: adminSessionSchema });
  },

  /** Games, players and the bot engine right now, from the server's memory. */
  live(): Promise<AdminLive> {
    return apiClient.get('/admin/live', { schema: adminLiveSchema });
  },

  /** The saved bot games over the range (#175); days start at the admin's midnight. */
  bots(range: BotStatsRange, utcOffset = viewerUtcOffset()): Promise<BotStats> {
    const query = new URLSearchParams({ range, utcOffset: String(utcOffset) });
    return apiClient.get(`/admin/bots?${query.toString()}`, { schema: botStatsSchema });
  },

  logSummary(filters: LogFilters, utcOffset = viewerUtcOffset()): Promise<LogSummary> {
    const query = logQuery(filters, utcOffset);
    return apiClient.get(`/admin/logs/summary?${query.toString()}`, { schema: logSummarySchema });
  },

  /** A page of entries, newest first; `before` = the last entry's id, for older ones. */
  logs(filters: LogFilters, before?: number, utcOffset = viewerUtcOffset()): Promise<LogPage> {
    const query = logQuery(filters, utcOffset);
    query.set('limit', String(LOG_PAGE_SIZE));
    if (before !== undefined) query.set('before', String(before));
    return apiClient.get(`/admin/logs?${query.toString()}`, { schema: logPageSchema });
  },

  /** Accounts, newest first; `search` = part of a username. */
  users({ search, page }: { search?: string; page: number }): Promise<AdminUserList> {
    const query = new URLSearchParams({ page: String(page), pageSize: String(USER_PAGE_SIZE) });
    if (search) query.set('search', search);
    return apiClient.get(`/admin/users?${query.toString()}`, { schema: adminUserListSchema });
  },

  /**
   * Ban a player: they can't sign in, and are signed out everywhere. 404 USER_NOT_FOUND;
   * 403 TARGET_IS_ADMIN (an admin, or yourself); 400 VALIDATION_ERROR (the reason).
   */
  async ban(username: string, request: BanRequest): Promise<AdminUser> {
    const { user } = await apiClient.post(`/admin/users/${part(username)}/ban`, {
      body: request,
      schema: adminUserResultSchema,
    });
    return user;
  },

  async unban(username: string): Promise<AdminUser> {
    const { user } = await apiClient.post(`/admin/users/${part(username)}/unban`, {
      schema: adminUserResultSchema,
    });
    return user;
  },

  /** Sign a player out everywhere, without a ban. */
  endSessions(username: string): Promise<void> {
    return apiClient.post(`/admin/users/${part(username)}/end-sessions`);
  },
};

/** TanStack Query keys for admin data: `all` as a prefix matches every one. */
export const adminKeys = {
  all: ['admin'] as const,
  session: () => [...adminKeys.all, 'session'] as const,
  live: () => [...adminKeys.all, 'live'] as const,
  bots: (range: BotStatsRange) => [...adminKeys.all, 'bots', range] as const,
  logSummary: (filters: LogFilters) => [...adminKeys.all, 'logs', 'summary', filters] as const,
  logs: (filters: LogFilters) => [...adminKeys.all, 'logs', 'list', filters] as const,
  users: (filter: { search?: string; page: number }) =>
    [...adminKeys.all, 'users', { search: filter.search ?? '', page: filter.page }] as const,
};
