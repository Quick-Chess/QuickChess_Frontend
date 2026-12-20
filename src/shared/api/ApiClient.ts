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
 * - The Android app (GitHub issue #72) has no cookies: given a TokenAuth (tokenAuth.ts), the
 *   client sends "Authorization: Bearer" and the client header instead, keeps the tokens from
 *   login/signup/refresh answers, renews with the stored refresh token (also at app start: the
 *   first 401 MISSING_TOKEN renews and repeats the call), and gets WebSocket tickets. The rest
 *   of the app doesn't know which way is used.
 *
 * Framework-agnostic: no React. One instance for the app: shared/api/instance.ts.
 */
import { z } from 'zod';
import { ApiError, isSessionRejected, NETWORK_ERROR_MESSAGE } from './ApiError.ts';
import type { TokenAuth } from './tokenAuth.ts';
import { readUpgradeDetails, type UpgradeRequired } from '../lib/upgradeRequired.ts';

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
  /** The Android app's tokens (instance.ts); the website leaves it out and uses cookies. */
  tokenAuth?: TokenAuth;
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

const wsTicketSchema = z.object({ ticket: z.string().min(1) });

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
   * Get new session cookies, or in the app new tokens (also used by the game socket on close
   * code 4409). Throws ApiError 401 if that isn't possible: log in again.
   */
  renewSession(): Promise<void> {
    this.#renewing ??= (
      this.#options.tokenAuth
        ? this.#renewTokens(this.#options.tokenAuth)
        : withLock(() => this.#send('POST', '/auth/refresh', {}))
    ).finally(() => {
      this.#renewing = undefined;
    });
    return this.#renewing;
  }

  /**
   * Log out on the backend: website, it removes the cookies; app, it ends the login of this
   * refresh token, and the tokens are forgotten here even if the backend can't be reached.
   */
  async endSession(): Promise<void> {
    const tokenAuth = this.#options.tokenAuth;
    if (!tokenAuth) {
      // keepalive: the browser finishes it even if the page navigates or the tab closes right
      // after "Log out"; otherwise it is cancelled, the cookies stay, and the next visit is still
      // logged in (#112). A simple request (no body, no custom header): no preflight needed.
      await this.#send('POST', '/auth/logout', { keepalive: true });
      return;
    }
    const refreshToken = await tokenAuth.refreshToken();
    await tokenAuth.clear();
    if (refreshToken) await this.#send('POST', '/auth/logout', { body: { refreshToken } });
  }

  /** Whether this client uses tokens (the Android app) instead of cookies (the website). */
  get usesTokens(): boolean {
    return this.#options.tokenAuth !== undefined;
  }

  /**
   * The query string the game's WebSocket URL needs. Website: none (the cookie goes along).
   * App: a single-use ticket for this game (30 s; backend #99) and the client version (#100).
   */
  async socketParams(gameId: string): Promise<Record<string, string>> {
    const tokenAuth = this.#options.tokenAuth;
    if (!tokenAuth) return {};
    const [{ ticket }, client] = await Promise.all([
      this.post('/ws-tickets', { body: { gameId }, schema: wsTicketSchema }),
      tokenAuth.client(),
    ]);
    return { ticket, client };
  }

  async #renewTokens(tokenAuth: TokenAuth): Promise<void> {
    const refreshToken = await tokenAuth.refreshToken();
    if (!refreshToken) throw new ApiError(401, 'MISSING_TOKEN', 'Not logged in');
    try {
      await this.#send('POST', '/auth/refresh', { body: { refreshToken } });
    } catch (error) {
      if (isSessionRejected(error)) await tokenAuth.clear(); // that login is over
      throw error;
    }
  }

  /** Whether a failed call is worth one renewal and a second try. */
  async #shouldRenew(error: unknown): Promise<boolean> {
    if (!(error instanceof ApiError)) return false;
    if (error.code === 'TOKEN_EXPIRED') return true;
    // App start: no access token in memory yet, but a refresh token in storage.
    const tokenAuth = this.#options.tokenAuth;
    return error.code === 'MISSING_TOKEN' && !!tokenAuth && !!(await tokenAuth.refreshToken());
  }

  async #call<T>(method: Method, path: string, options: RequestOptions<T>): Promise<T> {
    let json: unknown;
    try {
      json = await this.#send(method, path, options);
    } catch (error) {
      if (!(await this.#shouldRenew(error))) throw error;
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
  async #send(
    method: Method,
    path: string,
    options: { body?: unknown; keepalive?: boolean },
  ): Promise<unknown> {
    const doFetch = this.#options.fetch ?? fetch;
    const tokenAuth = this.#options.tokenAuth;
    const headers: Record<string, string> = {
      ...(options.body !== undefined && { 'content-type': 'application/json' }),
      ...this.#options.extraHeaders?.(),
      ...(tokenAuth && (await tokenAuth.headers(path))),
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
        // The app never sends cookies: it can't have any, and the backend refuses both kinds.
        credentials: tokenAuth ? 'omit' : 'include',
        headers,
        body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
      });
    } catch {
      clearTimeout(timer);
      throw new ApiError(0, 'NETWORK_ERROR', NETWORK_ERROR_MESSAGE);
    }

    const json: unknown = await res.json().catch(() => undefined);
    clearTimeout(timer);
    if (res.ok) {
      await tokenAuth?.accept(json); // login, signup, refresh: keep the new tokens
      return json;
    }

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
