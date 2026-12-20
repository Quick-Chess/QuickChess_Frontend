/**
 * How the Android app proves who it is (GitHub issue #72; backend #99).
 *
 * The bundled app's page runs on https://localhost, so the API's cookies are never sent. The app
 * logs in with tokens instead:
 *
 *   access token   in memory only (15 minutes); sent as "Authorization: Bearer"
 *   refresh token  in the phone's secure storage (Android Keystore), never in localStorage;
 *                  sent only to POST /auth/refresh and /auth/logout, in the body
 *   client header  "X-QuickChess-Client: android/<version>" on every request: the backend then
 *                  answers login, signup and refresh with the tokens instead of cookies
 *
 * The website never creates one of these: it keeps its httpOnly cookies (instance.ts decides).
 */
import { z } from 'zod';

/** Where the refresh token is kept between app starts (shared/native/secureStorage.ts). */
export interface TokenStorage {
  load(): Promise<string | undefined>;
  save(refreshToken: string): Promise<void>;
  clear(): Promise<void>;
}

export interface TokenAuthOptions {
  storage: TokenStorage;
  /** The client header's value, e.g. "android/1.4.2" (read once from the native app). */
  client: () => Promise<string>;
}

const tokensSchema = z.object({
  tokens: z.object({ accessToken: z.string().min(1), refreshToken: z.string().min(1) }),
});

/** Paths that must never carry the access token: they work without one, or with the refresh token. */
const NO_BEARER_PATHS = new Set(['/auth/login', '/auth/signup', '/auth/refresh', '/auth/logout']);

export class TokenAuth {
  readonly #options: TokenAuthOptions;
  #accessToken: string | undefined;
  /** undefined: not read from storage yet; null: there is none. */
  #refreshToken: string | null | undefined;
  #client: Promise<string> | undefined;

  constructor(options: TokenAuthOptions) {
    this.#options = options;
  }

  /** The headers for one request to `path`. */
  async headers(path: string): Promise<Record<string, string>> {
    this.#client ??= this.#options.client();
    const headers: Record<string, string> = { 'x-quickchess-client': await this.#client };
    if (this.#accessToken && !NO_BEARER_PATHS.has(path)) {
      headers.authorization = `Bearer ${this.#accessToken}`;
    }
    return headers;
  }

  /** The client header's value, for the WebSocket's `client` query (backend #100). */
  client(): Promise<string> {
    this.#client ??= this.#options.client();
    return this.#client;
  }

  /** The stored refresh token (read from secure storage the first time), if any. */
  async refreshToken(): Promise<string | undefined> {
    if (this.#refreshToken === undefined) {
      this.#refreshToken = (await this.#options.storage.load().catch(() => undefined)) ?? null;
    }
    return this.#refreshToken ?? undefined;
  }

  /** Keep the tokens of a login, signup or refresh answer ({ tokens }); other answers are ignored. */
  async accept(json: unknown): Promise<void> {
    const parsed = tokensSchema.safeParse(json);
    if (!parsed.success) return;
    const { accessToken, refreshToken } = parsed.data.tokens;
    this.#accessToken = accessToken;
    this.#refreshToken = refreshToken;
    await this.#options.storage.save(refreshToken);
  }

  /** Forget both tokens (logout, or the backend refused the refresh token). */
  async clear(): Promise<void> {
    this.#accessToken = undefined;
    this.#refreshToken = null;
    await this.#options.storage.clear().catch(() => undefined);
  }
}
