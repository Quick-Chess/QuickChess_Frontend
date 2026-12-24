/**
 * The one way to call the backend's HTTP API.
 *
 * - Cookies: the browser sends the httpOnly better-auth session cookie (set by sign-in or
 *   sign-up) with every call; `credentials: 'include'` makes it do that also when the backend is
 *   on another domain. The backend renews the session as it is used, so there is no renewal
 *   step here: a 401 means sign in again (Quick-Chess/QuickChess_Backend#131).
 * - Shapes: every answer is checked with the caller's zod schema. A mismatch is a bug: it is
 *   reported (console.error) and thrown as ApiError INVALID_RESPONSE, never shown raw.
 * - Errors: a failed call throws ApiError (see ApiError.ts), from either error body the backend
 *   sends (readErrorBody).
 * - The Android app uses the same cookies (GitHub issue #136): its page runs on
 *   https://chess.quadtekk.in, the API's site, so the WebView treats them as first-party.
 *
 * Framework-agnostic: no React. One instance for the app: shared/api/instance.ts.
 */
import { z } from 'zod';
import { ApiError, NETWORK_ERROR_MESSAGE, parseRetryAfter } from './ApiError.ts';
import { readUpgradeDetails, type UpgradeRequired } from '../lib/upgradeRequired.ts';

type Method = 'GET' | 'POST' | 'DELETE';

export interface RequestOptions<T> {
  /** Sent as JSON. */
  body?: unknown;
  /** The expected answer. Without one the answer is ignored (calls that return nothing). */
  schema?: z.ZodType<T>;
  /**
   * The browser finishes the request even if the page navigates or the tab closes right after
   * (sign-out, #112). Only for requests without a body, so no preflight is needed.
   */
  keepalive?: boolean;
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
  /**
   * Give up on a request after this long (ms): NETWORK_ERROR, so the page offers to retry
   * instead of waiting forever (#93). Default 20 s.
   */
  requestTimeoutMs?: number;
  /** HTTP 426 UPGRADE_REQUIRED: this app version is too old for the server (backend #100, #76). */
  onUpgradeRequired?: (info: UpgradeRequired) => void;
  /** More headers for every request, e.g. the Home Screen app's marker (backend #106). */
  extraHeaders?: () => Record<string, string>;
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

const DEFAULT_REQUEST_TIMEOUT_MS = 20_000;

const INVALID_RESPONSE_MESSAGE = 'Something went wrong. Please try again.';

function reportToConsole(details: InvalidResponse) {
  console.error('[api] The backend sent an unexpected answer', details);
}

export class ApiClient {
  readonly #options: ApiClientOptions;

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

  async #call<T>(method: Method, path: string, options: RequestOptions<T>): Promise<T> {
    const json = await this.#send(method, path, options);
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
  async #send(
    method: Method,
    path: string,
    options: { body?: unknown; keepalive?: boolean },
  ): Promise<unknown> {
    const doFetch = this.#options.fetch ?? fetch;
    const headers: Record<string, string> = {
      ...(options.body !== undefined && { 'content-type': 'application/json' }),
      ...this.#options.extraHeaders?.(),
    };
    // No answer within the limit (a stalled network, a server that accepts and never replies):
    // abort, and report it as a network error.
    const controller = new AbortController();
    const timer = setTimeout(
      () => controller.abort(),
      this.#options.requestTimeoutMs ?? DEFAULT_REQUEST_TIMEOUT_MS,
    );
    let res: Response;
    try {
      res = await doFetch(this.#options.url(path), {
        signal: controller.signal,
        method,
        ...(options.keepalive && { keepalive: true }),
        credentials: 'include',
        headers,
        body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
      });
    } catch {
      clearTimeout(timer);
      throw new ApiError(0, 'NETWORK_ERROR', NETWORK_ERROR_MESSAGE);
    }

    const json: unknown = await res.json().catch(() => undefined);
    clearTimeout(timer);
    if (res.ok) return json;

    const error = readErrorBody(json);
    // No error body: e.g. the proxy's own 502/504 page while the backend is down.
    if (!error) throw new ApiError(res.status, 'NETWORK_ERROR', NETWORK_ERROR_MESSAGE);

    if (res.status === 426 && error.code === 'UPGRADE_REQUIRED') {
      const info = readUpgradeDetails(error.details);
      if (info) this.#options.onUpgradeRequired?.(info);
    }

    const fieldErrors: Record<string, string> = {};
    if (error.code === 'VALIDATION_ERROR' && Array.isArray(error.details)) {
      for (const issue of error.details as FieldIssue[]) {
        if (typeof issue?.path === 'string' && typeof issue.message === 'string') {
          fieldErrors[issue.path] ??= issue.message; // first problem per field
        }
      }
    }
    throw new ApiError(res.status, error.code, error.message, fieldErrors, {
      details: error.details,
      retryAfterSeconds: parseRetryAfter(res.headers.get('Retry-After')),
    });
  }
}

/**
 * The backend's two error bodies: its own routes send `{ error: { code, message, details?,
 * requestId? } }`; better-auth's routes (/api/auth/*) send `{ code, message, details? }`.
 */
function readErrorBody(json: unknown): ErrorFields | undefined {
  if (!json || typeof json !== 'object') return undefined;
  const error: unknown = 'error' in json ? json.error : json;
  if (!error || typeof error !== 'object') return undefined;
  const { code, message, details } = error as Record<string, unknown>;
  if (typeof code !== 'string' || typeof message !== 'string') return undefined;
  return { code, message, details };
}
