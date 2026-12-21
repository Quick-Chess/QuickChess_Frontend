/**
 * The API client's rarer paths (#117): error bodies in unexpected shapes, the default report of
 * an unexpected answer, the session-renewal lock across tabs, and an app with no refresh token.
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { z } from 'zod';
import { fakeBackend } from '../../test/helpers.tsx';
import { ApiClient } from './ApiClient.ts';
import { TokenAuth, type TokenStorage } from './tokenAuth.ts';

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

describe('renewing the session (app)', () => {
  it('no refresh token stored → MISSING_TOKEN, without asking the server', async () => {
    const storage: TokenStorage = {
      load: async () => undefined,
      save: async () => {},
      clear: async () => {},
    };
    const tokenAuth = new TokenAuth({ storage, client: async () => 'android/1.0.9' });
    const requests = fakeBackend(() => ({ status: 204 }));
    await expect(new ApiClient({ url, tokenAuth }).renewSession()).rejects.toMatchObject({
      status: 401,
      code: 'MISSING_TOKEN',
    });
    expect(requests).toEqual([]);
  });
});
