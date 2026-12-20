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

  constructor(status: number, code: string, message: string, fieldErrors = {}) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
    this.fieldErrors = fieldErrors;
  }
}

/** The backend refused the session (no cookie, expired, unknown): the player must log in again. */
export function isSessionRejected(error: unknown): boolean {
  return error instanceof ApiError && error.status === 401;
}

export const NETWORK_ERROR_MESSAGE = 'Cannot reach the server. Is it running?';
