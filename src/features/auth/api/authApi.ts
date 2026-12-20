/**
 * Account calls: who is logged in, log in, sign up, log out, renew. The session itself lives in
 * httpOnly cookies the backend sets; page code never sees the tokens.
 */
import { apiClient } from '../../../shared/api/instance.ts';
import { authResultSchema, type AuthResult } from '../../../entities/player/model/player.ts';

export const authApi = {
  /** Who the session cookies belong to. ApiError 401 = nobody. */
  me(): Promise<AuthResult> {
    return apiClient.get('/me', { schema: authResultSchema });
  },

  /** `login` is a username or an email. */
  login(login: string, password: string): Promise<AuthResult> {
    return apiClient.post('/auth/login', { body: { login, password }, schema: authResultSchema });
  },

  signup(username: string, email: string, password: string): Promise<AuthResult> {
    return apiClient.post('/auth/signup', {
      body: { username, email, password },
      schema: authResultSchema,
    });
  },

  /** Only the backend can remove the httpOnly cookies; the app also forgets its tokens. */
  logout(): Promise<void> {
    return apiClient.endSession();
  },

  /** New session cookies (normally done by the ApiClient on TOKEN_EXPIRED). */
  refresh(): Promise<void> {
    return apiClient.renewSession();
  },
};
