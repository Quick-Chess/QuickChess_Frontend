/**
 * The first screen for someone not logged in: log in, or go to sign-up.
 * Already logged in → straight on to the lobby.
 */
import { useState, type FormEvent } from 'react';
import { Link, Navigate, useNavigate } from 'react-router';
import { ApiError } from '../api/http.ts';
import { AuthCard, Field, FormError, InviteNote, PrimaryButton } from '../components/forms.tsx';
import { SessionPending } from '../session/SessionPending.tsx';
import {
  invitedGameId,
  isSessionPending,
  useReturnTo,
  useSession,
  type ReturnTo,
} from '../session/session.ts';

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
      setError(
        e instanceof ApiError
          ? (Object.values(e.fieldErrors)[0] ?? e.message)
          : 'Something went wrong. Please try again.',
      );
      setBusy(false);
    }
  }

  // Keep the "where to go afterwards" when switching to the sign-up form.
  const keepReturnTo: ReturnTo = { from: returnTo };
  const gameId = invitedGameId(returnTo);

  return (
    <AuthCard title="Log in">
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
        <FormError>{error}</FormError>
        <PrimaryButton type="submit" busy={busy}>
          {busy ? 'Logging in…' : 'Log in'}
        </PrimaryButton>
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
