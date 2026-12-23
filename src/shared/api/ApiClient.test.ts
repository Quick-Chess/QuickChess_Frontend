import { afterEach, describe, expect, it, vi } from 'vitest';
import { z } from 'zod';
import { errorBody, fakeBackend } from '../../test/helpers.tsx';
import { ApiClient } from './ApiClient.ts';
import { ApiError, parseRetryAfter } from './ApiError.ts';

const url = (path: string) => `/api${path}`;
const okSchema = z.object({ ok: z.boolean() });

function client(reportInvalidResponse = vi.fn()) {
  return { api: new ApiClient({ url, reportInvalidResponse }), reportInvalidResponse };
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('ApiClient', () => {
  it('sends to /api with the session cookies and the JSON body; returns the checked JSON', async () => {
    const requests = fakeBackend(() => ({ status: 201, body: { ok: true, extra: 'dropped' } }));

    const result = await client().api.post('/games', {
      body: { color: 'white' },
      schema: okSchema,
    });

    expect(result).toEqual({ ok: true });
    expect(requests).toEqual([
      { method: 'POST', path: '/games', body: { color: 'white' }, withCookies: true },
    ]);
  });

  it('without a schema the answer is ignored', async () => {
    fakeBackend(() => ({ status: 204 }));

    await expect(client().api.delete('/games/x')).resolves.toBeUndefined();
  });

  it("an error response → ApiError with the server's code and message", async () => {
    fakeBackend(() => ({ status: 409, body: errorBody('GAME_FULL', 'Full') }));

    await expect(client().api.post('/games/x/join')).rejects.toMatchObject({
      status: 409,
      code: 'GAME_FULL',
      message: 'Full',
    });
  });

  it("keeps the error's details and the Retry-After header (in seconds) (#58)", async () => {
    fakeBackend(() => ({
      status: 503,
      body: errorBody('BOT_BUSY', 'The computer is busy', { reason: 'capacity' }),
      headers: { 'Retry-After': '30' },
    }));
    await expect(client().api.post('/games/bot')).rejects.toMatchObject({
      code: 'BOT_BUSY',
      details: { reason: 'capacity' },
      retryAfterSeconds: 30,
    });
  });

  it('no Retry-After header → retryAfterSeconds undefined', async () => {
    fakeBackend(() => ({ status: 409, body: errorBody('GAME_FULL', 'Full') }));
    const error = await client()
      .api.get('/x')
      .catch((e: unknown) => e);
    expect(error).toBeInstanceOf(ApiError);
    expect((error as ApiError).retryAfterSeconds).toBeUndefined();
    expect((error as ApiError).details).toBeUndefined();
  });

  it('validation errors → the first message per field', async () => {
    fakeBackend(() => ({
      status: 400,
      body: errorBody('VALIDATION_ERROR', 'Invalid', [
        { path: 'password', message: 'Too short' },
        { path: 'password', message: 'Second problem' },
        { path: 'email', message: 'Bad email' },
      ]),
    }));

    const error = (await client()
      .api.post('/auth/signup')
      .catch((e: unknown) => e)) as ApiError;

    expect(error.fieldErrors).toEqual({ password: 'Too short', email: 'Bad email' });
  });

  it('server unreachable (fetch fails, or the proxy answers without our error body)', async () => {
    const { api } = client();
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('Failed to fetch')));
    await expect(api.get('/x')).rejects.toMatchObject({ status: 0, code: 'NETWORK_ERROR' });

    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response('Bad gateway', { status: 502 })));
    await expect(api.get('/x')).rejects.toMatchObject({ status: 502, code: 'NETWORK_ERROR' });
  });

  it('an answer that does not match the schema is reported as a bug, not shown raw', async () => {
    fakeBackend(() => ({ status: 200, body: { ok: 'yes' } }));
    const { api, reportInvalidResponse } = client();

    const error = await api.get('/x', { schema: okSchema }).catch((e: unknown) => e);

    expect(error).toBeInstanceOf(ApiError);
    expect(error).toMatchObject({
      code: 'INVALID_RESPONSE',
      message: 'Something went wrong. Please try again.',
    });
    expect(reportInvalidResponse).toHaveBeenCalledWith(
      expect.objectContaining({ method: 'GET', path: '/x', issues: expect.any(Array) }),
    );
  });

  it('TOKEN_EXPIRED → renews the session once, then repeats the call', async () => {
    let expired = true;
    const requests = fakeBackend(({ path }) => {
      if (path === '/auth/refresh') {
        expired = false;
        return { status: 204 };
      }
      return expired
        ? { status: 401, body: errorBody('TOKEN_EXPIRED', 'Expired') }
        : { status: 200, body: { ok: true } };
    });

    await expect(client().api.get('/me', { schema: okSchema })).resolves.toEqual({ ok: true });
    expect(requests.map((r) => r.path)).toEqual(['/me', '/auth/refresh', '/me']);
  });

  it('calls that expire together share ONE renewal (a refresh token works only once)', async () => {
    let expired = true;
    const requests = fakeBackend(({ path }) => {
      if (path === '/auth/refresh') {
        expired = false;
        return { status: 204 };
      }
      return expired
        ? { status: 401, body: errorBody('TOKEN_EXPIRED', 'Expired') }
        : { status: 200, body: { ok: true } };
    });
    const { api } = client();

    await Promise.all([
      api.get('/a', { schema: okSchema }),
      api.get('/b', { schema: okSchema }),
      api.get('/c', { schema: okSchema }),
    ]);

    expect(requests.filter((r) => r.path === '/auth/refresh')).toHaveLength(1);
  });

  it('a failed renewal → ApiError 401 (log in again), without a second attempt', async () => {
    const requests = fakeBackend(({ path }) =>
      path === '/auth/refresh'
        ? { status: 401, body: errorBody('INVALID_REFRESH_TOKEN', 'Log in again') }
        : { status: 401, body: errorBody('TOKEN_EXPIRED', 'Expired') },
    );

    await expect(client().api.get('/me', { schema: okSchema })).rejects.toMatchObject({
      status: 401,
    });
    expect(requests.map((r) => r.path)).toEqual(['/me', '/auth/refresh']);
  });

  it('a request with no answer gives up after the time limit → NETWORK_ERROR (#93)', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(
        (_url: string, init: RequestInit) =>
          new Promise((_resolve, reject) => {
            init.signal?.addEventListener('abort', () =>
              reject(new DOMException('Aborted', 'AbortError')),
            );
          }),
      ),
    );
    const api = new ApiClient({ url, requestTimeoutMs: 50 });

    await expect(api.get('/me')).rejects.toMatchObject({ status: 0, code: 'NETWORK_ERROR' });
  });

  it('426 UPGRADE_REQUIRED reports the minimum version, then throws (#76)', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () =>
        Response.json(
          {
            error: {
              code: 'UPGRADE_REQUIRED',
              message: 'Update the app',
              details: { minVersion: '1.0.9', downloadUrl: 'https://example.com/q.apk' },
            },
          },
          { status: 426 },
        ),
      ),
    );
    const onUpgradeRequired = vi.fn();
    const api = new ApiClient({ url, onUpgradeRequired });

    await expect(api.get('/me')).rejects.toMatchObject({ status: 426, code: 'UPGRADE_REQUIRED' });
    expect(onUpgradeRequired).toHaveBeenCalledWith({
      minVersion: '1.0.9',
      downloadUrl: 'https://example.com/q.apk',
    });
  });

  it('adds the extra headers to every request (the Home Screen app, backend #106)', async () => {
    const fetchMock = vi.fn(
      async () => new Response(JSON.stringify({ ok: true }), { status: 200 }),
    );
    vi.stubGlobal('fetch', fetchMock);
    const api = new ApiClient({
      url,
      extraHeaders: () => ({ 'x-quickchess-surface': 'home-screen' }),
    });

    await api.get('/me', { schema: okSchema });

    const init = (fetchMock.mock.calls[0] as unknown as [string, RequestInit])[1];
    expect(init.headers).toMatchObject({ 'x-quickchess-surface': 'home-screen' });
  });
});

describe('parseRetryAfter', () => {
  const now = Date.parse('2026-12-23T10:00:00Z');
  it.each([
    ['30', 30],
    [' 5 ', 5],
    ['0', 0],
    ['Wed, 23 Dec 2026 10:00:45 GMT', 45],
    ['Wed, 23 Dec 2026 09:59:00 GMT', 0],
  ])('%j → %j', (value, seconds) => {
    expect(parseRetryAfter(value, now)).toBe(seconds);
  });

  it.each([[null], [''], ['-5'], ['1.5'], ['soon']])('%j → undefined', (value) => {
    expect(parseRetryAfter(value, now)).toBeUndefined();
  });
});
