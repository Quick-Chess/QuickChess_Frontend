/**
 * Keeps track of who is using the app.
 *
 * The login tokens live in httpOnly cookies that the backend sets on login and signup, and
 * api/http.ts renews. Page code never sees them (so an XSS bug cannot steal them); the browser
 * sends them with every backend call. All tabs share them, so the whole browser is one player:
 * a login lasts until 7 days without use.
 *
 * When the page opens, GET /me says who the cookies belong to. A 401 (no cookies, or an
 * expired/unknown one) means "nobody"; no answer at all (server down) means "unreachable",
 * and the page offers to try again rather than showing the login screen.
 */
import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import { api, isSessionRejected } from '../api/http.ts';
import type { AuthResult } from '../api/types.ts';
import { SessionContext, type Session, type SessionActions } from './session.ts';

async function restoreSession(): Promise<Session> {
  try {
    const { user } = await api<AuthResult>('GET', '/me');
    return { kind: 'user', user };
  } catch (error) {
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

  const login = useCallback(async (login: string, password: string) => {
    const { user } = await api<AuthResult>('POST', '/auth/login', { body: { login, password } });
    setSession({ kind: 'user', user });
  }, []);

  const signup = useCallback(async (username: string, email: string, password: string) => {
    const { user } = await api<AuthResult>('POST', '/auth/signup', {
      body: { username, email, password },
    });
    setSession({ kind: 'user', user });
  }, []);

  const logout = useCallback(() => {
    setSession({ kind: 'none' });
    // Only the backend can remove an httpOnly cookie. If this call fails (server down), the
    // page still shows "nobody"; the old cookie is replaced by the next login.
    api<void>('POST', '/auth/logout').catch(() => undefined);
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
