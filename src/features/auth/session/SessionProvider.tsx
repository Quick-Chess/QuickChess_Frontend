/**
 * Keeps track of who is using the app.
 *
 * The login tokens live in httpOnly cookies that the backend sets on login and signup, and
 * the ApiClient (shared/api) renews. Page code never sees them (so an XSS bug cannot steal them); the browser
 * sends them with every backend call. All tabs share them, so the whole browser is one player:
 * a login lasts until 7 days without use.
 *
 * When the page opens, GET /me says who the cookies belong to. A 401 (no cookies, or an
 * expired/unknown one) means "nobody"; no answer at all (server down) means "unreachable",
 * and the page offers to try again rather than showing the login screen.
 *
 * The Android app has no cookies (GitHub issue #72): the ApiClient keeps tokens instead, and
 * GET /me at start renews from the refresh token in secure storage. Nothing here changes.
 *
 * A 401 from any later query or mutation is reported through shared/api/sessionEvents.ts and
 * also means "nobody" (RequireSession then shows the login screen).
 *
 * One device per account (backend #163): signing in on another device ends this one's session.
 * The backend says so (401 SIGNED_IN_ELSEWHERE; the game socket closes with "Signed in on another
 * device"), and the login screen then says "You signed in on another device". The session's
 * cookies are removed too: the backend's 5-minute cache cookie would otherwise still pass some
 * requests for a few minutes.
 */
import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import { authApi } from '../api/authApi.ts';
import {
  isSessionRejected,
  isSignedInElsewhere,
  onSessionRejected,
} from '../../../shared/api/index.ts';
import {
  SessionContext,
  type Session,
  type SessionActions,
  type SignOutReason,
} from './session.ts';

async function restoreSession(): Promise<Session> {
  try {
    const { user } = await authApi.me();
    return { kind: 'user', user };
  } catch (error) {
    if (isSignedInElsewhere(error)) {
      authApi.logout().catch(() => undefined); // the leftover cache cookie
      return { kind: 'none', signedInElsewhere: true };
    }
    return isSessionRejected(error) ? { kind: 'none' } : { kind: 'unreachable' };
  }
}

export function SessionProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session>({ kind: 'loading' });
  // Changing it asks GET /me again (see retry).
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let cancelled = false;
    restoreSession().then((restored) => {
      if (!cancelled) setSession(restored);
    });
    return () => {
      cancelled = true;
    };
  }, [attempt]);

  const logout = useCallback((reason?: SignOutReason) => {
    setSession(
      reason === 'signed-in-elsewhere'
        ? { kind: 'none', signedInElsewhere: true }
        : { kind: 'none' },
    );
    // Only the backend can remove an httpOnly cookie. If this call fails (server down), the
    // page still shows "nobody"; the old cookie is replaced by the next login.
    authApi.logout().catch(() => undefined);
  }, []);

  // Any query or mutation that the backend answers with 401: back to "nobody".
  useEffect(
    () =>
      onSessionRejected(({ signedInElsewhere }) => {
        if (signedInElsewhere) logout('signed-in-elsewhere');
        else setSession({ kind: 'none' });
      }),
    [logout],
  );

  const login = useCallback(async (login: string, password: string) => {
    const { user } = await authApi.login(login, password);
    setSession({ kind: 'user', user });
  }, []);

  const signup = useCallback(async (username: string, email: string, password: string) => {
    const { user } = await authApi.signup(username, email, password);
    setSession({ kind: 'user', user });
  }, []);

  const retry = useCallback(() => {
    setSession({ kind: 'loading' });
    setAttempt((n) => n + 1);
  }, []);

  const value = useMemo<SessionActions>(
    () => ({ session, login, signup, logout, retry }),
    [session, login, signup, logout, retry],
  );

  return <SessionContext.Provider value={value}>{children}</SessionContext.Provider>;
}
