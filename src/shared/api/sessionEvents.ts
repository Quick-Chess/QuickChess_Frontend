/**
 * "The backend rejected the session" (a 401 anywhere): the query client reports it here and the
 * session listens, so the player goes back to the login screen from any query or mutation.
 * `signedInElsewhere`: the 401 was SIGNED_IN_ELSEWHERE (the account signed in on another device).
 */
import { ApiError } from './ApiError.ts';

type Listener = (rejection: { signedInElsewhere: boolean }) => void;

const listeners = new Set<Listener>();

/** Call `listener` whenever a rejected session is reported. Returns the unsubscribe function. */
export function onSessionRejected(listener: Listener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function reportSessionRejected(error?: unknown): void {
  const rejection = { signedInElsewhere: isSignedInElsewhere(error) };
  for (const listener of listeners) listener(rejection);
}

/** A 401 because the account signed in on another device (one device per account, backend #163). */
export function isSignedInElsewhere(error: unknown): boolean {
  return error instanceof ApiError && error.status === 401 && error.code === SIGNED_IN_ELSEWHERE;
}

/** The backend's 401 code, and the WebSocket close reason, for "signed in on another device". */
export const SIGNED_IN_ELSEWHERE = 'SIGNED_IN_ELSEWHERE';
export const SIGNED_IN_ELSEWHERE_CLOSE_REASON = 'Signed in on another device';
