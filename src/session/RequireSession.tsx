/**
 * Wraps pages that need a logged-in user. Without one, it sends the visitor to the login
 * screen and remembers where they wanted to go. Only a shared game link is honoured
 * afterwards (see useReturnTo): log in or sign up → that game; anything else → the lobby.
 */
import type { ReactNode } from 'react';
import { Navigate, useLocation } from 'react-router';
import { SessionPending } from './SessionPending.tsx';
import { isSessionPending, useSession, type ReturnTo } from './session.ts';

export function RequireSession({ children }: { children: ReactNode }) {
  const { session } = useSession();
  const location = useLocation();

  if (isSessionPending(session)) return <SessionPending />;
  if (session.kind === 'none') {
    const state: ReturnTo = { from: location.pathname + location.search };
    return <Navigate to="/" replace state={state} />;
  }
  return children;
}
