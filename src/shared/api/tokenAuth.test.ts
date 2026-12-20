/** The Android app's token login in the ApiClient (GitHub issue #72). */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { z } from 'zod';
import { errorBody, fakeBackend } from '../../test/helpers.tsx';
import { ApiClient } from './ApiClient.ts';
import { TokenAuth, type TokenStorage } from './tokenAuth.ts';

const url = (path: string) => `/api${path}`;
const userSchema = z.object({ user: z.object({ username: z.string() }) });
const user = { username: 'alice', email: 'a@example.com', createdAt: '2026-01-01T00:00:00Z' };

function memoryStorage(initial?: string) {
  let value = initial;
  const storage: TokenStorage & { value(): string | undefined } = {
    load: vi.fn(async () => value),
    save: vi.fn(async (token: string) => {
      value = token;
    }),
    clear: vi.fn(async () => {
      value = undefined;
    }),
    value: () => value,
  };
  return storage;
}

function appClient(storage = memoryStorage()) {
  const tokenAuth = new TokenAuth({ storage, client: async () => 'android/1.4.2' });
  return { api: new ApiClient({ url, tokenAuth }), storage };
}

const tokens = (n: number) => ({
  accessToken: `access.${n}.x`,
  refreshToken: `refresh.${n}.x`,
  accessTokenExpiresAt: '2026-01-01T00:15:00Z',
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('ApiClient in the Android app (tokens)', () => {
  it('login: no cookies, the client header, no bearer; keeps the tokens (refresh token in secure storage)', async () => {
    const requests = fakeBackend((req) =>
      req.path === '/auth/login' ? { status: 200, body: { user, tokens: tokens(1) } } : undefined,
    );
    const { api, storage } = appClient();

    const result = await api.post('/auth/login', {
      body: { login: 'alice', password: 'pw' },
      schema: userSchema,
    });

    expect(result).toEqual({ user: { username: 'alice' } }); // the tokens never reach the app
    expect(requests[0]).toMatchObject({ withCookies: false, client: 'android/1.4.2' });
    expect(requests[0]!.authorization).toBeUndefined();
    expect(storage.value()).toBe('refresh.1.x');
  });

  it('later calls carry the access token as a bearer token', async () => {
    const requests = fakeBackend((req) => {
      if (req.path === '/auth/login') return { status: 200, body: { user, tokens: tokens(1) } };
      if (req.path === '/me') return { status: 200, body: { user } };
      return undefined;
    });
    const { api } = appClient();
    await api.post('/auth/login', { body: {} });

    await api.get('/me', { schema: userSchema });

    expect(requests[1]).toMatchObject({ path: '/me', authorization: 'Bearer access.1.x' });
  });

  it('app start: no access token, a stored refresh token → renews (body), then repeats the call', async () => {
    const requests = fakeBackend((req) => {
      if (req.path === '/auth/refresh') return { status: 200, body: { tokens: tokens(2) } };
      if (req.path === '/me' && req.authorization === 'Bearer access.2.x') {
        return { status: 200, body: { user } };
      }
      if (req.path === '/me') return { status: 401, body: errorBody('MISSING_TOKEN', 'No') };
      return undefined;
    });
    const { api, storage } = appClient(memoryStorage('refresh.1.x'));

    await expect(api.get('/me', { schema: userSchema })).resolves.toEqual({
      user: { username: 'alice' },
    });
    expect(requests.map((r) => r.path)).toEqual(['/me', '/auth/refresh', '/me']);
    expect(requests[1]).toMatchObject({ body: { refreshToken: 'refresh.1.x' } });
    expect(requests[1]!.authorization).toBeUndefined();
    expect(storage.value()).toBe('refresh.2.x'); // rotated
  });

  it('app start without a stored token: 401, no renewal attempt', async () => {
    const requests = fakeBackend(() => ({ status: 401, body: errorBody('MISSING_TOKEN', 'No') }));
    const { api } = appClient();

    await expect(api.get('/me')).rejects.toMatchObject({ status: 401 });
    expect(requests).toHaveLength(1);
  });

  it('TOKEN_EXPIRED → one renewal for all waiting calls, then each call is repeated', async () => {
    let renewals = 0;
    fakeBackend((req) => {
      if (req.path === '/auth/login') return { status: 200, body: { user, tokens: tokens(1) } };
      if (req.path === '/auth/refresh') {
        renewals++;
        return { status: 200, body: { tokens: tokens(2) } };
      }
      return req.authorization === 'Bearer access.2.x'
        ? { status: 200, body: { user } }
        : { status: 401, body: errorBody('TOKEN_EXPIRED', 'Expired') };
    });
    const { api } = appClient();
    await api.post('/auth/login', { body: {} });

    await Promise.all([api.get('/me'), api.get('/me/games'), api.get('/me/stats')]);
    expect(renewals).toBe(1);
  });

  it('a refused refresh token → both tokens forgotten, 401 for the caller', async () => {
    fakeBackend((req) =>
      req.path === '/auth/refresh'
        ? { status: 401, body: errorBody('INVALID_TOKEN', 'Log in again') }
        : { status: 401, body: errorBody('MISSING_TOKEN', 'No') },
    );
    const { api, storage } = appClient(memoryStorage('refresh.old.x'));

    await expect(api.get('/me')).rejects.toMatchObject({ status: 401 });
    expect(storage.clear).toHaveBeenCalled();
    expect(storage.value()).toBeUndefined();
  });

  it('logout: sends the refresh token in the body and forgets the tokens, even if the backend is down', async () => {
    const requests = fakeBackend(() => ({ status: 204 }));
    const { api, storage } = appClient(memoryStorage('refresh.1.x'));
    await api.endSession();
    expect(requests[0]).toMatchObject({
      path: '/auth/logout',
      body: { refreshToken: 'refresh.1.x' },
    });
    expect(storage.value()).toBeUndefined();

    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('offline')));
    const offline = appClient(memoryStorage('refresh.2.x'));
    await expect(offline.api.endSession()).rejects.toMatchObject({ code: 'NETWORK_ERROR' });
    expect(offline.storage.value()).toBeUndefined();
  });

  it('socketParams: a ticket for the game plus the client version', async () => {
    const requests = fakeBackend((req) =>
      req.path === '/ws-tickets'
        ? { status: 201, body: { ticket: 'abc123', expiresAt: '2026-01-01T00:00:30Z' } }
        : undefined,
    );
    const { api } = appClient();

    await expect(api.socketParams('23456789')).resolves.toEqual({
      ticket: 'abc123',
      client: 'android/1.4.2',
    });
    expect(requests[0]).toMatchObject({ method: 'POST', body: { gameId: '23456789' } });
  });
});

describe('ApiClient on the website (cookies) is unchanged', () => {
  it('no client header, no bearer, cookies; socketParams is empty; logout has no body', async () => {
    const requests = fakeBackend(() => ({ status: 204 }));
    const api = new ApiClient({ url });

    await api.endSession();
    await expect(api.socketParams('23456789')).resolves.toEqual({});
    expect(api.usesTokens).toBe(false);
    expect(requests).toEqual([
      { method: 'POST', path: '/auth/logout', body: undefined, withCookies: true },
    ]);
    expect(requests[0]!.client).toBeUndefined();
  });

  it('logout survives the page closing or navigating: keepalive on the website only (#112)', async () => {
    const fetchMock = vi.fn(async () => new Response(null, { status: 204 }));
    vi.stubGlobal('fetch', fetchMock);
    const initOf = (call: number) =>
      (fetchMock.mock.calls[call] as unknown as [string, RequestInit])[1];

    await new ApiClient({ url }).endSession();
    expect(initOf(0)).toMatchObject({ method: 'POST', keepalive: true, credentials: 'include' });
    expect(initOf(0).body).toBeUndefined(); // a simple request: no preflight

    await appClient(memoryStorage('refresh.1.x')).api.endSession();
    expect(initOf(1).keepalive).toBeUndefined(); // the app forgets its tokens locally anyway
  });
});
