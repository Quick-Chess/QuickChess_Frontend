/**
 * Shown while it isn't known yet who is using the app: asking the server ('loading'), or the
 * server didn't answer ('unreachable').
 *
 * Unreachable (no connection, or the server is down): it asks again by itself — as soon as the
 * phone or computer is back online, and otherwise after 5, 10, 20, then every 30 seconds — and
 * "Try again" asks at once. In the Android app this is the offline screen (#71).
 */
import { useEffect, useState } from 'react';
import { useSession } from './session.ts';
import { Alert, Button, Spinner } from '../../../shared/ui/index.ts';

/** Waits between automatic attempts, in seconds; the last one repeats. */
const RETRY_DELAYS_S = [5, 10, 20, 30];

/** Failed attempts in a row (picks the next wait); back to 0 once the server answers. */
let failedInARow = 0;

export function SessionPending() {
  const { session, retry } = useSession();

  // The server answered (this screen goes away): the next outage starts with a short wait.
  useEffect(
    () => () => {
      failedInARow = 0;
    },
    [],
  );

  if (session.kind !== 'unreachable') return <Spinner label="Loading…" />;
  // A new attempt that failed again is a new countdown.
  return <Unreachable retry={retry} />;
}

function Unreachable({ retry }: { retry(): void }) {
  const [secondsLeft, setSecondsLeft] = useState(
    () => RETRY_DELAYS_S[Math.min(failedInARow, RETRY_DELAYS_S.length - 1)]!,
  );

  useEffect(() => {
    failedInARow += 1;
    const tick = setInterval(() => setSecondsLeft((left) => left - 1), 1000);
    window.addEventListener('online', retry);
    return () => {
      clearInterval(tick);
      window.removeEventListener('online', retry);
    };
  }, [retry]);

  useEffect(() => {
    if (secondsLeft <= 0) retry();
  }, [secondsLeft, retry]);

  return (
    <div className="space-y-3">
      <Alert tone="error">Cannot reach the server. Check your connection and try again.</Alert>
      <div className="flex flex-wrap items-center gap-3">
        <Button size="sm" onClick={retry}>
          Try again
        </Button>
        {secondsLeft > 0 && (
          <span className="text-sm text-ink-subtle">Trying again in {secondsLeft} s…</span>
        )}
      </div>
    </div>
  );
}
