/**
 * Calls to the backend's HTTP API (where the backend is: see backendUrl.ts).
 *
 * Who is calling: the browser sends the httpOnly session cookies (set by login or
 * signup) with every call. `credentials: 'include'` makes it do that also when the
 * backend is on another domain (NEXT_PUBLIC_BACKEND_URL).
 *
 * The backend's access token lasts 15 minutes; renewing it happens here, unnoticed by the rest
 * of the app.
 *
 * A failed request throws ApiError with the backend's error code and message, and for
 * validation errors the per-field problems.
 */
import { apiUrl } from './backendUrl.ts';
import type { ErrorBody } from './types.ts';

export class ApiError extends Error {
  readonly status: number;
  readonly code: string;
  /** For VALIDATION_ERROR: field name → message, e.g. { password: 'Password must be ...' }. */
  readonly fieldErrors: Record<string, string>;

  constructor(status: number, code: string, message: string, fieldErrors = {}) {
    super(message);
    this.status = status;
    this.code = code;
    this.fieldErrors = fieldErrors;
  }
}

/** The backend refused the session (no cookie, expired, unknown): the player must log in again. */
export function isSessionRejected(error: unknown): boolean {
  return error instanceof ApiError && error.status === 401;
}

interface FieldIssue {
  path: string;
  message: string;
}

type Method = 'GET' | 'POST' | 'DELETE';
type Options = { body?: unknown };

/** Call the backend. If the access token has expired: renew it and call again. */
export async function api<T>(method: Method, path: string, options: Options = {}): Promise<T> {
  try {
    return await send<T>(method, path, options);
  } catch (error) {
    if (!(error instanceof ApiError && error.code === 'TOKEN_EXPIRED')) throw error;
    await renewSession();
    return send<T>(method, path, options);
  }
}

let renewing: Promise<void> | undefined;

/**
 * Get new session cookies. Throws ApiError 401 if that isn't possible: log in again.
 *
 * A refresh token works only once, so there must never be two renewals at the same time:
 *   in this tab        → everyone waits for the one already running (`renewing`)
 *   in several tabs    → a browser-wide lock: the next tab renews with the cookies just set
 */
export function renewSession(): Promise<void> {
  renewing ??= withLock(() => send<void>('POST', '/auth/refresh')).finally(() => {
    renewing = undefined;
  });
  return renewing;
}

/** Web Locks exist on https and localhost; without them only this tab is coordinated. */
async function withLock(action: () => Promise<void>): Promise<void> {
  if (!navigator.locks) return action();
  await navigator.locks.request('qc-renew-session', action);
}

async function send<T>(method: Method, path: string, options: Options = {}): Promise<T> {
  let res: Response;
  try {
    res = await fetch(apiUrl(path), {
      method,
      credentials: 'include',
      headers: options.body !== undefined ? { 'content-type': 'application/json' } : {},
      body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
    });
  } catch {
    throw new ApiError(0, 'NETWORK_ERROR', 'Cannot reach the server. Is it running?');
  }

  const json: unknown = await res.json().catch(() => undefined);
  if (res.ok) return json as T;

  const error = (json as ErrorBody | undefined)?.error;
  if (!error) {
    // e.g. the proxy's own 502/504 when the backend is down
    throw new ApiError(res.status, 'NETWORK_ERROR', 'Cannot reach the server. Is it running?');
  }

  const fieldErrors: Record<string, string> = {};
  if (error.code === 'VALIDATION_ERROR' && Array.isArray(error.details)) {
    for (const issue of error.details as FieldIssue[]) {
      fieldErrors[issue.path] ??= issue.message; // first problem per field
    }
  }
  throw new ApiError(res.status, error.code, error.message, fieldErrors);
}
