/**
 * Keeps track of who is using the app.
 *
 * The login tokens live in httpOnly cookies that the backend sets on login and signup, and
 * the ApiClient (shared/api) renews. Page code never sees them (so an XSS bug cannot steal them); the browser
 * sends them with every backend call. All tabs share them, so the whole browser is one player:
 * a login lasts until 7 days without use.
 *
 * When the page opens, GET /me (the TanStack Query `authKeys.me` query) says who the cookies belong to. A 401 (no cookies, or an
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
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useCallback, useEffect, useMemo, type ReactNode } from 'react';
import { authApi } from '../api/authApi.ts';
import { authKeys } from '../api/queryKeys.ts';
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

/** What the `me` query holds: the answer to "who is logged in", once known. */
type KnownSession = Extract<Session, { kind: 'none' } | { kind: 'user' }>;

/**
 * GET /me as a session. A 401 is an answer ("nobody"), not an error; only no answer at all (the
 * server down) is an error, shown as "unreachable".
 */
async function fetchSession(): Promise<KnownSession> {
  try {
    const { user } = await authApi.me();
    return { kind: 'user', user };
  } catch (error) {
    if (isSignedInElsewhere(error)) {
      authApi.logout().catch(() => undefined); // the leftover cache cookie
      return { kind: 'none', signedInElsewhere: true };
    }
    if (isSessionRejected(error)) return { kind: 'none' };
    throw error;
  }
}

export function SessionProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient();
  const me = useQuery({
    queryKey: authKeys.me,
    queryFn: fetchSession,
    // Asked once per page load; afterwards the session changes only by the actions below (or a
    // 401 anywhere). "Try again" after "unreachable" asks again (retry).
    retry: false,
    staleTime: Infinity,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
  });

  const { isPending, isError, data } = me;
  const session = useMemo<Session>(
    () => (isPending ? { kind: 'loading' } : isError ? { kind: 'unreachable' } : data),
    [isPending, isError, data],
  );

  /**
   * The session is now `next`. Another player's server data (games, record) must not show:
   * everything else the query cache holds is dropped.
   */
  const become = useCallback(
    (next: KnownSession) => {
      queryClient.removeQueries({ predicate: (query) => query.queryKey[0] !== authKeys.me[0] });
      queryClient.setQueryData(authKeys.me, next);
    },
    [queryClient],
  );

  const logout = useCallback(
    (reason?: SignOutReason) => {
      become(
        reason === 'signed-in-elsewhere'
          ? { kind: 'none', signedInElsewhere: true }
          : { kind: 'none' },
      );
      // Only the backend can remove an httpOnly cookie. If this call fails (server down), the
      // page still shows "nobody"; the old cookie is replaced by the next login.
      authApi.logout().catch(() => undefined);
    },
    [become],
  );

  // Any query or mutation that the backend answers with 401: back to "nobody".
  useEffect(
    () =>
      onSessionRejected(({ signedInElsewhere }) => {
        if (signedInElsewhere) logout('signed-in-elsewhere');
        else become({ kind: 'none' });
      }),
    [logout, become],
  );

  const login = useCallback(
    async (login: string, password: string) => {
      const { user } = await authApi.login(login, password);
      become({ kind: 'user', user });
    },
    [become],
  );

  const signup = useCallback(
    async (username: string, email: string, password: string) => {
      const { user } = await authApi.signup(username, email, password);
      become({ kind: 'user', user });
    },
    [become],
  );

  // Back to "loading" and ask again.
  const retry = useCallback(() => {
    void queryClient.resetQueries({ queryKey: authKeys.me });
  }, [queryClient]);

  const value = useMemo<SessionActions>(
    () => ({ session, login, signup, logout, retry }),
    [session, login, signup, logout, retry],
  );

  return <SessionContext.Provider value={value}>{children}</SessionContext.Provider>;
}
