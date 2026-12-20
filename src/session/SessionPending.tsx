/**
 * Shown while it isn't known yet who is using the app: asking the server ('loading'), or the
 * server didn't answer ('unreachable', with a button to ask again).
 */
import { useSession } from './session.ts';
import { Alert, Button, Spinner } from '../shared/ui/index.ts';

export function SessionPending() {
  const { session, retry } = useSession();

  if (session.kind !== 'unreachable') return <Spinner label="Loading…" />;
  return (
    <div className="space-y-3">
      <Alert tone="error">Cannot reach the server. Check your connection and try again.</Alert>
      <Button size="sm" onClick={retry}>
        Try again
      </Button>
    </div>
  );
}
