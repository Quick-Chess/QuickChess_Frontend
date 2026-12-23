/**
 * The first screen for someone not logged in: log in, or go to sign-up.
 * Already logged in → straight on to the lobby.
 */
import { useState, type FormEvent } from 'react';
import { Link, Navigate, useNavigate } from 'react-router';
import { AuthCard, InviteNote } from './AuthCard.tsx';
import { Alert, Button, Field } from '../../../shared/ui/index.ts';
import { SessionPending } from '../session/SessionPending.tsx';
import {
  invitedGameId,
  isSessionPending,
  useReturnTo,
  useSession,
  type ReturnTo,
} from '../session/session.ts';
import { toUserMessage } from '../../../shared/lib/errors.ts';

export default function LoginPage() {
  const { session, login } = useSession();
  const navigate = useNavigate();
  const returnTo = useReturnTo();

  const [loginName, setLoginName] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();

  if (isSessionPending(session)) return <SessionPending />;
  if (session.kind !== 'none') return <Navigate to={returnTo} replace />;

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError(undefined);
    try {
      await login(loginName, password);
      navigate(returnTo, { replace: true });
    } catch (e) {
      // A field problem (e.g. "Enter a valid username or email") says more than the message.
      setError(toUserMessage(e, { preferFieldError: true }));
      setBusy(false);
    }
  }

  // Keep the "where to go afterwards" when switching to the sign-up form.
  const keepReturnTo: ReturnTo = { from: returnTo };
  const gameId = invitedGameId(returnTo);

  return (
    <AuthCard title="Log in">
      {session.signedInElsewhere && (
        <Alert tone="warning">
          You signed in on another device, so you were signed out here. A game in progress goes on
          there. Log in again to play on this device.
        </Alert>
      )}
      {gameId && <InviteNote gameId={gameId}>Log in or sign up to join it.</InviteNote>}
      <form onSubmit={onSubmit} className="space-y-4" noValidate>
        <Field
          id="login"
          label="Username or email"
          autoComplete="username"
          value={loginName}
          onChange={(e) => setLoginName(e.target.value)}
          required
        />
        <Field
          id="password"
          label="Password"
          type="password"
          autoComplete="current-password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          required
        />
        <Alert tone="error">{error}</Alert>
        <Button type="submit" variant="primary" fullWidth busy={busy}>
          {busy ? 'Logging in…' : 'Log in'}
        </Button>
      </form>

      <p className="text-center text-sm text-stone-400">
        No account?{' '}
        <Link to="/signup" state={keepReturnTo} className="text-amber-400 underline">
          Sign up
        </Link>
      </p>
    </AuthCard>
  );
}
