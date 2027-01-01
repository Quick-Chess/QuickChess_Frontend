/**
 * Which better-auth route each account call uses (FE #123): an email address signs in by email,
 * anything else by username, after trimming and lowercasing (as the backend compares them); the
 * password is sent as typed. Sign-up, verifying the email (#215) and sign-out too.
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from '../../../shared/api/ApiError.ts';
import { ALICE_USER, authErrorBody, fakeBackend } from '../../../test/helpers.tsx';
import { authApi, unverifiedEmailOf } from './authApi.ts';

afterEach(() => {
  vi.unstubAllGlobals();
});

const SIGN_IN_EMAIL = '/api/auth/sign-in/email';
const SIGN_IN_USERNAME = '/api/auth/sign-in/username';
const PASSWORD = '  Pass Word '; // spaces and capitals: never trimmed or lowercased

describe('login: the sign-in route', () => {
  it.each([
    ['an email', 'alice@example.com', SIGN_IN_EMAIL, { email: 'alice@example.com' }],
    [
      'an email typed with spaces and capitals',
      '  Alice@Example.COM ',
      SIGN_IN_EMAIL,
      { email: 'alice@example.com' },
    ],
    ['a username', 'alice', SIGN_IN_USERNAME, { username: 'alice' }],
    [
      'a username typed with spaces and capitals',
      ' Alice ',
      SIGN_IN_USERNAME,
      { username: 'alice' },
    ],
    ['a username with "@" (the backend allows it)', 'a@b', SIGN_IN_USERNAME, { username: 'a@b' }],
    [
      '"@" without a domain ending (not the backend\'s email rule)',
      'alice@localhost',
      SIGN_IN_USERNAME,
      { username: 'alice@localhost' },
    ],
  ])('%s → %s', async (_case, login, path, fields) => {
    const requests = fakeBackend(() => ({ status: 200, body: { user: ALICE_USER } }));

    await expect(authApi.login(login, PASSWORD)).resolves.toEqual({ user: ALICE_USER });

    expect(requests).toEqual([
      expect.objectContaining({
        method: 'POST',
        path,
        body: { ...fields, password: PASSWORD },
        withCookies: true,
      }),
    ]);
  });

  it('an answer without the user → ApiError INVALID_RESPONSE (checked with authResultSchema)', async () => {
    fakeBackend(() => ({ status: 200, body: { redirect: false } }));
    vi.spyOn(console, 'error').mockImplementation(() => {});

    const error = await authApi.login('alice', PASSWORD).catch((e: unknown) => e);

    expect(error).toBeInstanceOf(ApiError);
    expect(error).toMatchObject({ code: 'INVALID_RESPONSE' });
  });
});

describe('an unverified account (#215)', () => {
  const refusedWith = async (status: number, body: unknown) => {
    fakeBackend(() => ({ status, body }));
    return authApi.login('alice', PASSWORD).catch((e: unknown) => e);
  };

  it('a sign-in refused with EMAIL_NOT_VERIFIED gives the email to verify', async () => {
    const error = await refusedWith(
      403,
      authErrorBody('EMAIL_NOT_VERIFIED', 'Email not verified', { email: 'alice@example.com' }),
    );

    expect(unverifiedEmailOf(error)).toBe('alice@example.com');
  });

  it('any other error gives none', async () => {
    const error = await refusedWith(401, authErrorBody('INVALID_USERNAME_OR_PASSWORD', 'Invalid'));

    expect(unverifiedEmailOf(error)).toBeUndefined();
    expect(unverifiedEmailOf(new Error('x'))).toBeUndefined();
  });

  it('verifyEmail → the code is sent as "otp"; the answer is the user', async () => {
    const requests = fakeBackend(() => ({ status: 200, body: { user: ALICE_USER } }));

    await expect(authApi.verifyEmail('alice@example.com', '012345')).resolves.toEqual({
      user: ALICE_USER,
    });

    expect(requests).toEqual([
      expect.objectContaining({
        method: 'POST',
        path: '/api/auth/email-otp/verify-email',
        body: { email: 'alice@example.com', otp: '012345' },
        withCookies: true,
      }),
    ]);
  });

  it('resendCode → a new code for the email', async () => {
    const requests = fakeBackend(() => ({ status: 200, body: { success: true } }));

    await authApi.resendCode('alice@example.com');

    expect(requests).toEqual([
      expect.objectContaining({
        method: 'POST',
        path: '/api/auth/email-otp/send-verification-otp',
        body: { email: 'alice@example.com', type: 'email-verification' },
      }),
    ]);
  });
});

describe('signup and logout', () => {
  it('signup → /api/auth/sign-up/email with the username as better-auth\'s "name"', async () => {
    const requests = fakeBackend(() => ({ status: 200, body: { user: ALICE_USER } }));

    await authApi.signup('alice', 'alice@example.com', 'secret123');

    expect(requests).toEqual([
      expect.objectContaining({
        method: 'POST',
        path: '/api/auth/sign-up/email',
        body: {
          username: 'alice',
          email: 'alice@example.com',
          password: 'secret123',
          name: 'alice',
        },
        withCookies: true,
      }),
    ]);
  });

  it('logout → /api/auth/sign-out, keepalive, no body (#112)', async () => {
    const requests = fakeBackend(() => ({ status: 200, body: { success: true } }));

    await authApi.logout();

    expect(requests).toEqual([
      expect.objectContaining({ method: 'POST', path: '/api/auth/sign-out', body: undefined }),
    ]);
    const [, init] = vi.mocked(fetch).mock.calls[0]!;
    expect(init).toMatchObject({ keepalive: true, credentials: 'include' });
  });
});
