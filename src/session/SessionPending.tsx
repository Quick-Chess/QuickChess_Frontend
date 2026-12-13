/**
 * Shown while it isn't known yet who is using the app: asking the server ('loading'), or the
 * server didn't answer ('unreachable', with a button to ask again).
 */
import { useSession } from './session.ts';

export function SessionPending() {
  const { session, retry } = useSession();

  if (session.kind !== 'unreachable') return <p className="text-stone-400">Loading…</p>;
  return (
    <div className="space-y-3">
      <p role="alert" className="rounded-md bg-red-950 px-3 py-2 text-sm text-red-300">
        Cannot reach the server. Check your connection and try again.
      </p>
      <button
        type="button"
        onClick={retry}
        className="rounded-md border border-stone-600 px-3 py-1.5 text-sm hover:bg-stone-800"
      >
        Try again
      </button>
    </div>
  );
}
