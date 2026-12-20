/**
 * Who is using the app: nobody yet, or a logged-in user.
 *
 * Provided by <SessionProvider> (SessionProvider.tsx); read it anywhere with useSession().
 */
import { createContext, useContext } from 'react';
import { useLocation } from 'react-router';
import { GAME_ID_PATTERN } from '../entities/game/index.ts';
import type { User } from '../entities/player/index.ts';

export type Session =
  /** Asking the server who the session cookie belongs to (first moments after the page opens). */
  | { kind: 'loading' }
  /** That question got no answer (server down, network): "try again" is shown. */
  | { kind: 'unreachable' }
  /** Not logged in: the login screen is shown. */
  | { kind: 'none' }
  | { kind: 'user'; user: User };

export interface SessionActions {
  session: Session;
  /** `login` is a username or an email. Throws ApiError on failure. */
  login(login: string, password: string): Promise<void>;
  /** Throws ApiError on failure (e.g. USERNAME_TAKEN, VALIDATION_ERROR). */
  signup(username: string, email: string, password: string): Promise<void>;
  /** Go back to "nobody" and ask the backend to remove the session cookies. */
  logout(): void;
  /** Ask the server again who the session cookie belongs to (after 'unreachable'). */
  retry(): void;
}

export const SessionContext = createContext<SessionActions | undefined>(undefined);

export function useSession(): SessionActions {
  const value = useContext(SessionContext);
  if (!value) throw new Error('useSession() must be used inside <SessionProvider>');
  return value;
}

/** Router state carrying the page to return to after logging in (see RequireSession). */
export interface ReturnTo {
  from?: string;
}

const GAME_PATH = new RegExp(`^/game/(${GAME_ID_PATTERN})$`);

/**
 * Where to go after logging in or signing up: a shared game link
 * the visitor opened (so they join that game), otherwise the lobby. Other remembered pages
 * (Past games, a replay) are ignored on purpose: a fresh login always starts in the lobby.
 */
export function useReturnTo(): string {
  const state = useLocation().state as ReturnTo | null;
  const from = state?.from;
  return from && GAME_PATH.test(from) ? from : '/lobby';
}

/** The game ID if `returnTo` is a shared game link, else undefined. */
export function invitedGameId(returnTo: string): string | undefined {
  return GAME_PATH.exec(returnTo)?.[1];
}

/** Whether it isn't known yet who is using the app (then show <SessionPending /> instead). */
export function isSessionPending(session: Session): boolean {
  return session.kind === 'loading' || session.kind === 'unreachable';
}

/** The name to show for the current player. */
export function displayName(session: Session): string | undefined {
  return session.kind === 'user' ? session.user.username : undefined;
}
