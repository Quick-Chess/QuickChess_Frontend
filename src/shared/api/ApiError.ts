/**
 * A failed backend call: the backend's error code and message, and for validation errors the
 * per-field problems. Codes the app adds itself:
 *   NETWORK_ERROR     the server couldn't be reached (status 0), or a proxy answered with its
 *                     own non-JSON page (e.g. 502 while the backend restarts)
 *   INVALID_RESPONSE  the answer didn't match the expected shape: a bug (frontend and backend
 *                     out of step). Reported to the console; the player sees a generic text.
 */
export class ApiError extends Error {
  readonly status: number;
  readonly code: string;
  /** For VALIDATION_ERROR: field name → message, e.g. { password: 'Password must be ...' }. */
  readonly fieldErrors: Record<string, string>;
  /** The error's `details` as the server sent them (unchecked: read them with a schema). */
  readonly details: unknown;
  /** Seconds to wait before trying again (the Retry-After header, e.g. 503 BOT_BUSY, 429). */
  readonly retryAfterSeconds: number | undefined;

  constructor(
    status: number,
    code: string,
    message: string,
    fieldErrors: Record<string, string> = {},
    extra: { details?: unknown; retryAfterSeconds?: number } = {},
  ) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
    this.fieldErrors = fieldErrors;
    this.details = extra.details;
    this.retryAfterSeconds = extra.retryAfterSeconds;
  }
}

/**
 * The Retry-After header in whole seconds: a number of seconds, or an HTTP date (counted from
 * `now`). Missing, malformed or negative values → undefined; a date in the past → 0.
 */
export function parseRetryAfter(value: string | null, now = Date.now()): number | undefined {
  if (value === null) return undefined;
  const text = value.trim();
  if (/^\d+$/.test(text)) return Number(text);
  if (!/[a-z]/i.test(text)) return undefined; // e.g. "-5" or "1.5": not a valid value
  const at = Date.parse(text);
  if (Number.isNaN(at)) return undefined;
  return Math.max(0, Math.ceil((at - now) / 1000));
}

/** The backend refused the session (no cookie, expired, unknown): the player must log in again. */
export function isSessionRejected(error: unknown): boolean {
  return error instanceof ApiError && error.status === 401;
}

export const NETWORK_ERROR_MESSAGE = 'Cannot reach the server. Is it running?';
