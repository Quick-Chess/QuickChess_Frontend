/**
 * Account calls: who is signed in, sign in, sign up, sign out. Sign-in, sign-up and sign-out are
 * better-auth's routes on the backend, /api/auth/* (Quick-Chess/QuickChess_Backend#131). The
 * session itself is better-auth's httpOnly cookie; page code never sees it.
 */
import { ApiError } from '../../../shared/api/ApiError.ts';
import { apiClient } from '../../../shared/api/instance.ts';
import { z } from 'zod';
import { authResultSchema, type AuthResult } from '../../../entities/player/model/player.ts';

/**
 * An email address, as the backend decides it (EMAIL in its src/validators/auth.validators.ts):
 * name@domain.ending. A username is never one, but may contain "@" ("a@b"), so "contains @" is
 * not enough to pick the email sign-in.
 */
const EMAIL = /^[a-z0-9!#$%&'*+/=?^_`{|}~.-]+@(?:[a-z0-9-]+\.)+[a-z]{2,}$/;

/** The email in a sign-in refused with EMAIL_NOT_VERIFIED (GitHub issue #215). */
const unverifiedDetailsSchema = z.object({ email: z.string() });

/** The account's email if this sign-in was refused because it isn't verified yet, else undefined. */
export function unverifiedEmailOf(error: unknown): string | undefined {
  if (!(error instanceof ApiError) || error.code !== 'EMAIL_NOT_VERIFIED') return undefined;
  return unverifiedDetailsSchema.safeParse(error.details).data?.email;
}

export const authApi = {
  /** Who the session cookie belongs to. ApiError 401 = nobody. */
  me(): Promise<AuthResult> {
    return apiClient.get('/me', { schema: authResultSchema });
  },

  /** `login` is a username or an email. */
  login(login: string, password: string): Promise<AuthResult> {
    // The backend compares both in lowercase, without spaces around them.
    const name = login.trim().toLowerCase();
    return EMAIL.test(name)
      ? apiClient.post('/api/auth/sign-in/email', {
          body: { email: name, password },
          schema: authResultSchema,
        })
      : apiClient.post('/api/auth/sign-in/username', {
          body: { username: name, password },
          schema: authResultSchema,
        });
  },

  /** Creates the account and sends a code to its email. No session until verifyEmail. */
  signup(username: string, email: string, password: string): Promise<void> {
    // better-auth requires a name; the backend sets it to the username in any case.
    return apiClient.post('/api/auth/sign-up/email', {
      body: { username, email, password, name: username },
    });
  },

  /** The 6-digit code from the email: verifies it and signs the player in. */
  verifyEmail(email: string, code: string): Promise<AuthResult> {
    return apiClient.post('/api/auth/email-otp/verify-email', {
      body: { email, otp: code },
      schema: authResultSchema,
    });
  },

  /** Sends a new code; the one before stops working. */
  resendCode(email: string): Promise<void> {
    return apiClient.post('/api/auth/email-otp/send-verification-otp', {
      body: { email, type: 'email-verification' },
    });
  },

  /**
   * Only the backend can remove the httpOnly cookies. keepalive: the browser finishes it even if
   * the page navigates or the tab closes right after "Log out"; otherwise it is cancelled, the
   * cookies stay, and the next visit is still signed in (#112).
   */
  logout(): Promise<void> {
    return apiClient.post('/api/auth/sign-out', { keepalive: true });
  },
};
