/**
 * The API client's rarer paths (#117): error bodies in unexpected shapes, the default report of
 * an unexpected answer, the session-renewal lock across tabs, and logout.
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { z } from 'zod';
import { fakeBackend } from '../../test/helpers.tsx';
import { ApiClient } from './ApiClient.ts';

const url = (path: string) => `/api${path}`;

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('error bodies', () => {
  it.each([
    ['no error field', { message: 'x' }],
    ['error is not an object', { error: 'boom' }],
    ['code is not a string', { error: { code: 42, message: 'x' } }],
    ['message is missing', { error: { code: 'X' } }],
    ['not even JSON', undefined],
  ])('%s → a generic error with the HTTP status', async (_case, body) => {
    fakeBackend(() => ({ status: 503, body }));
    const api = new ApiClient({ url });
    await expect(api.get('/me')).rejects.toMatchObject({ status: 503 });
  });
});

describe('an answer the schema does not accept', () => {
  it('is reported to the console by default (no reporter given)', async () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => {});
    fakeBackend(() => ({ status: 200, body: { unexpected: true } }));
    const api = new ApiClient({ url });
    await expect(api.get('/me', { schema: z.object({ ok: z.boolean() }) })).rejects.toThrow();
    expect(error).toHaveBeenCalledWith(
      '[api] The backend sent an unexpected answer',
      expect.anything(),
    );
  });
});

describe('renewing the session (website)', () => {
  it('with Web Locks: the renewal runs inside the shared lock, so tabs take turns', async () => {
    const request = vi.fn(async (_name: string, action: () => Promise<void>) => action());
    vi.stubGlobal('navigator', { ...navigator, locks: { request } });
    const requests = fakeBackend(() => ({ status: 204 }));
    await new ApiClient({ url }).renewSession();
    expect(request).toHaveBeenCalledWith('qc-renew-session', expect.any(Function));
    expect(requests.map((r) => r.path)).toEqual(['/auth/refresh']);
  });

  it('without Web Locks (plain http): renews directly', async () => {
    vi.stubGlobal('navigator', { ...navigator, locks: undefined });
    const requests = fakeBackend(() => ({ status: 204 }));
    await new ApiClient({ url }).renewSession();
    expect(requests.map((r) => r.path)).toEqual(['/auth/refresh']);
  });
});

describe('cookies, the website and the Android app alike (#136)', () => {
  it('every request sends the cookies and no app header; logout has no body', async () => {
    const requests = fakeBackend(() => ({ status: 204 }));
    const api = new ApiClient({ url });
    await api.get('/me');
    await api.endSession();
    expect(requests).toEqual([
      { method: 'GET', path: '/me', body: undefined, withCookies: true },
      { method: 'POST', path: '/auth/logout', body: undefined, withCookies: true },
    ]);
    expect(requests.every((r) => r.client === undefined)).toBe(true);
  });

  it('logout survives the page closing or navigating: keepalive, a simple request (#112)', async () => {
    const fetchMock = vi.fn(async () => new Response(null, { status: 204 }));
    vi.stubGlobal('fetch', fetchMock);
    await new ApiClient({ url }).endSession();
    const init = (fetchMock.mock.calls[0] as unknown as [string, RequestInit])[1];
    expect(init).toMatchObject({ method: 'POST', keepalive: true, credentials: 'include' });
    expect(init.body).toBeUndefined(); // no preflight
    expect(init.headers).toEqual({});
  });

  it('401 MISSING_TOKEN (not logged in) is not renewed: only TOKEN_EXPIRED is', async () => {
    const requests = fakeBackend(() => ({
      status: 401,
      body: { error: { code: 'MISSING_TOKEN', message: 'Not logged in' } },
    }));
    await expect(new ApiClient({ url }).get('/me')).rejects.toMatchObject({
      code: 'MISSING_TOKEN',
    });
    expect(requests.map((r) => r.path)).toEqual(['/me']);
  });
});
