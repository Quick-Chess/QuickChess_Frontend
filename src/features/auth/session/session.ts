/**
 * Who is using the app: nobody yet, or a logged-in user.
 *
 * Provided by <SessionProvider> (SessionProvider.tsx); read it anywhere with useSession().
 */
import { createContext, useContext } from 'react';
import { useLocation } from 'react-router';
import { GAME_ID_PATTERN } from '../../../entities/game/index.ts';
import type { User } from '../../../entities/player/index.ts';
import { isSignedInElsewhere } from '../../../shared/api/index.ts';

export type Session =
  /** Asking the server who the session cookie belongs to (first moments after the page opens). */
  | { kind: 'loading' }
  /** That question got no answer (server down, network): "try again" is shown. */
  | { kind: 'unreachable' }
  /**
   * Not logged in: the login screen is shown. `signedInElsewhere`: this device was signed out
   * because the account signed in on another device (one device per account, backend #163);
   * the login screen says so.
   */
  | { kind: 'none'; signedInElsewhere?: boolean }
  | { kind: 'user'; user: User };

export interface SessionActions {
  session: Session;
  /** `login` is a username or an email. Throws ApiError on failure. */
  login(login: string, password: string): Promise<void>;
  /** Enter the code sent to `email`: verified and logged in. Throws ApiError on failure. */
  verifyEmail(email: string, code: string): Promise<void>;
  /**
   * Go back to "nobody" and ask the backend to remove the session cookies. `reason`
   * 'signed-in-elsewhere': the account signed in on another device; the login screen says so.
   */
  logout(reason?: SignOutReason): void;
  /** Ask the server again who the session cookie belongs to (after 'unreachable'). */
  retry(): void;
}

/** Why the app signed this device out by itself (rather than the player pressing Log out). */
export type SignOutReason = 'signed-in-elsewhere';

/** The sign-out reason a refused request carries (401 SIGNED_IN_ELSEWHERE), if any. */
export function signOutReasonOf(error: unknown): SignOutReason | undefined {
  return isSignedInElsewhere(error) ? 'signed-in-elsewhere' : undefined;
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

/** Router state of the verify page (GitHub issue #215): whose email, and where to go afterwards. */
export interface VerifyEmailState extends ReturnTo {
  email: string;
}

const GAME_PATH = new RegExp(`^/game/(${GAME_ID_PATTERN})$`);
/** Links people share (#182): a public replay and a profile. Returned to after login, too. */
const SHARED_PATHS = [
  GAME_PATH,
  new RegExp(`^/games/${GAME_ID_PATTERN}/replay$`),
  /^\/players\/[^/?#]{1,120}$/, // a username, URL-encoded (any printable character)
  // The admin area (#153), with its filters: an admin signed out there signs in and goes back.
  /^\/admin(\/[a-z]+)?(\?[^#]*)?$/,
];

/**
 * Where to go after logging in or signing up: a shared link the visitor opened (a game, so they
 * join it; a public replay or a profile, #182) or the admin area (#153), otherwise the lobby. Other remembered pages (Past
 * games, your replay) are ignored on purpose: a fresh login always starts in the lobby.
 */
export function useReturnTo(): string {
  const state = useLocation().state as ReturnTo | null;
  const from = state?.from;
  return from && SHARED_PATHS.some((path) => path.test(from)) ? from : '/lobby';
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
