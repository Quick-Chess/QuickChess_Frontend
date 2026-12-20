/**
 * "The backend rejected the session" (a 401 anywhere): the query client reports it here and the
 * session listens, so the player goes back to the login screen from any query or mutation.
 */
type Listener = () => void;

const listeners = new Set<Listener>();

/** Call `listener` whenever a rejected session is reported. Returns the unsubscribe function. */
export function onSessionRejected(listener: Listener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function reportSessionRejected(): void {
  for (const listener of listeners) listener();
}
