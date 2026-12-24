/**
 * Account calls: who is signed in, sign in, sign up, sign out. Sign-in, sign-up and sign-out are
 * better-auth's routes on the backend, /api/auth/* (Quick-Chess/QuickChess_Backend#131). The
 * session itself is better-auth's httpOnly cookie; page code never sees it.
 */
import { apiClient } from '../../../shared/api/instance.ts';
import { authResultSchema, type AuthResult } from '../../../entities/player/model/player.ts';

/**
 * An email address, as the backend decides it (EMAIL in its src/validators/auth.validators.ts):
 * name@domain.ending. A username is never one, but may contain "@" ("a@b"), so "contains @" is
 * not enough to pick the email sign-in.
 */
const EMAIL = /^[a-z0-9!#$%&'*+/=?^_`{|}~.-]+@(?:[a-z0-9-]+\.)+[a-z]{2,}$/;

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

  signup(username: string, email: string, password: string): Promise<AuthResult> {
    // better-auth requires a name; the backend sets it to the username in any case.
    return apiClient.post('/api/auth/sign-up/email', {
      body: { username, email, password, name: username },
      schema: authResultSchema,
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
