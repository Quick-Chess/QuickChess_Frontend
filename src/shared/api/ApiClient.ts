/**
 * The one way to call the backend's HTTP API.
 *
 * - Cookies: the browser sends the httpOnly session cookies (set by login or signup) with every
 *   call; `credentials: 'include'` makes it do that also when the backend is on another domain.
 * - Renewal: the access token lasts 15 minutes. On `401 TOKEN_EXPIRED` the client renews the
 *   session once (POST /auth/refresh) and repeats the call, unnoticed by the rest of the app.
 *   A refresh token works only once, so there is never more than one renewal at a time: in a
 *   tab, every caller waits for the one running; across tabs, a browser-wide lock
 *   (navigator.locks) makes the next tab renew with the cookies just set.
 * - Shapes: every answer is checked with the caller's zod schema. A mismatch is a bug: it is
 *   reported (console.error) and thrown as ApiError INVALID_RESPONSE, never shown raw.
 * - Errors: a failed call throws ApiError (see ApiError.ts).
 *
 * Framework-agnostic: no React. One instance for the app: shared/api/instance.ts.
 */
import type { z } from 'zod';
import { ApiError, NETWORK_ERROR_MESSAGE } from './ApiError.ts';

type Method = 'GET' | 'POST' | 'DELETE';

export interface RequestOptions<T> {
  /** Sent as JSON. */
  body?: unknown;
  /** The expected answer. Without one the answer is ignored (calls that return nothing). */
  schema?: z.ZodType<T>;
}

export interface InvalidResponse {
  method: Method;
  path: string;
  issues: unknown;
}

export interface ApiClientOptions {
  /** The full URL for a backend path such as "/games/abc" (shared/api/urls.ts). */
  url: (path: string) => string;
  /** Defaults to the global fetch (looked up at call time, so tests can replace it). */
  fetch?: typeof fetch;
  /** Where a response that doesn't match its schema is reported. Defaults to console.error. */
  reportInvalidResponse?: (details: InvalidResponse) => void;
}

interface FieldIssue {
  path?: unknown;
  message?: unknown;
}

interface ErrorFields {
  code: string;
  message: string;
  details?: unknown;
}

const INVALID_RESPONSE_MESSAGE = 'Something went wrong. Please try again.';

function reportToConsole(details: InvalidResponse) {
  console.error('[api] The backend sent an unexpected answer', details);
}

export class ApiClient {
  readonly #options: ApiClientOptions;
  #renewing: Promise<void> | undefined;

  constructor(options: ApiClientOptions) {
    this.#options = options;
  }

  get<T = void>(path: string, options: RequestOptions<T> = {}): Promise<T> {
    return this.#call('GET', path, options);
  }

  post<T = void>(path: string, options: RequestOptions<T> = {}): Promise<T> {
    return this.#call('POST', path, options);
  }

  delete<T = void>(path: string, options: RequestOptions<T> = {}): Promise<T> {
    return this.#call('DELETE', path, options);
  }

  /**
   * Get new session cookies (also used by the game socket on close code 4409). Throws ApiError
   * 401 if that isn't possible: log in again.
   */
  renewSession(): Promise<void> {
    this.#renewing ??= withLock(() => this.#send('POST', '/auth/refresh', {})).finally(() => {
      this.#renewing = undefined;
    });
    return this.#renewing;
  }

  async #call<T>(method: Method, path: string, options: RequestOptions<T>): Promise<T> {
    let json: unknown;
    try {
      json = await this.#send(method, path, options);
    } catch (error) {
      if (!(error instanceof ApiError && error.code === 'TOKEN_EXPIRED')) throw error;
      await this.renewSession();
      json = await this.#send(method, path, options);
    }
    if (!options.schema) return undefined as T;

    const parsed = options.schema.safeParse(json);
    if (parsed.success) return parsed.data;
    (this.#options.reportInvalidResponse ?? reportToConsole)({
      method,
      path,
      issues: parsed.error.issues,
    });
    throw new ApiError(200, 'INVALID_RESPONSE', INVALID_RESPONSE_MESSAGE);
  }

  /** One request. Resolves with the JSON body (undefined if none); throws ApiError otherwise. */
  async #send(method: Method, path: string, options: { body?: unknown }): Promise<unknown> {
    const doFetch = this.#options.fetch ?? fetch;
    let res: Response;
    try {
      res = await doFetch(this.#options.url(path), {
        method,
        credentials: 'include',
        headers: options.body !== undefined ? { 'content-type': 'application/json' } : {},
        body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
      });
    } catch {
      throw new ApiError(0, 'NETWORK_ERROR', NETWORK_ERROR_MESSAGE);
    }

    const json: unknown = await res.json().catch(() => undefined);
    if (res.ok) return json;

    const error = readErrorBody(json);
    // No error body: e.g. the proxy's own 502/504 page while the backend is down.
    if (!error) throw new ApiError(res.status, 'NETWORK_ERROR', NETWORK_ERROR_MESSAGE);

    const fieldErrors: Record<string, string> = {};
    if (error.code === 'VALIDATION_ERROR' && Array.isArray(error.details)) {
      for (const issue of error.details as FieldIssue[]) {
        if (typeof issue?.path === 'string' && typeof issue.message === 'string') {
          fieldErrors[issue.path] ??= issue.message; // first problem per field
        }
      }
    }
    throw new ApiError(res.status, error.code, error.message, fieldErrors);
  }
}

/** The backend's error body: { error: { code, message, details?, requestId? } }. */
function readErrorBody(json: unknown): ErrorFields | undefined {
  if (!json || typeof json !== 'object' || !('error' in json)) return undefined;
  const error: unknown = json.error;
  if (!error || typeof error !== 'object') return undefined;
  const { code, message, details } = error as Record<string, unknown>;
  if (typeof code !== 'string' || typeof message !== 'string') return undefined;
  return { code, message, details };
}

/** Web Locks exist on https and localhost; without them only this tab is coordinated. */
async function withLock(action: () => Promise<unknown>): Promise<void> {
  if (!navigator.locks) {
    await action();
    return;
  }
  await navigator.locks.request('qc-renew-session', async () => {
    await action();
  });
}
