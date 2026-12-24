/**
 * The API client's rarer paths (#117): error bodies in unexpected shapes, the default report of
 * an unexpected answer, cookies and keepalive.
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

describe('cookies, the website and the Android app alike (#136)', () => {
  it('every request sends the cookies and no app header; a POST without body has none', async () => {
    const requests = fakeBackend(() => ({ status: 204 }));
    const api = new ApiClient({ url });
    await api.get('/me');
    await api.post('/api/auth/sign-out');
    expect(requests).toEqual([
      { method: 'GET', path: '/me', body: undefined, withCookies: true },
      { method: 'POST', path: '/api/auth/sign-out', body: undefined, withCookies: true },
    ]);
    expect(requests.every((r) => r.client === undefined)).toBe(true);
  });

  it('keepalive: survives the page closing or navigating, a simple request (#112)', async () => {
    const fetchMock = vi.fn(async () => new Response(null, { status: 204 }));
    vi.stubGlobal('fetch', fetchMock);
    await new ApiClient({ url }).post('/api/auth/sign-out', { keepalive: true });
    const init = (fetchMock.mock.calls[0] as unknown as [string, RequestInit])[1];
    expect(init).toMatchObject({ method: 'POST', keepalive: true, credentials: 'include' });
    expect(init.body).toBeUndefined(); // no preflight
    expect(init.headers).toEqual({});
  });
});
