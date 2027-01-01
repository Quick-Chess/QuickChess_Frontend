/**
 * Sign-up form: username, email, password. The server checks the rules and its messages are
 * shown next to the fields; the browser only checks that the two passwords match. The new account
 * then enters the code sent to its email (VerifyEmailPage, GitHub issue #215).
 */
import { useState, type FormEvent } from 'react';
import { Link, Navigate, useNavigate } from 'react-router';
import { authApi } from '../api/authApi.ts';
import { AuthCard, InviteNote } from './AuthCard.tsx';
import { Alert, Button, Field } from '../../../shared/ui/index.ts';
import { SessionPending } from '../session/SessionPending.tsx';
import {
  invitedGameId,
  isSessionPending,
  useReturnTo,
  useSession,
  type ReturnTo,
  type VerifyEmailState,
} from '../session/session.ts';
import { ApiError } from '../../../shared/api/index.ts';
import { toUserMessage } from '../../../shared/lib/errors.ts';

type FieldName = 'username' | 'email' | 'password' | 'confirm';

export default function SignupPage() {
  const { session } = useSession();
  const returnTo = useReturnTo();
  const navigate = useNavigate();

  const [username, setUsername] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  const [fieldErrors, setFieldErrors] = useState<Partial<Record<FieldName, string>>>({});

  if (isSessionPending(session)) return <SessionPending />;
  if (session.kind !== 'none') return <Navigate to={returnTo} replace />;

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    setError(undefined);
    setFieldErrors({});

    if (password !== confirm) {
      setFieldErrors({ confirm: 'The passwords do not match' });
      return;
    }

    setBusy(true);
    try {
      await authApi.signup(username, email, password);
      const state: VerifyEmailState = { email: email.trim(), from: returnTo };
      void navigate('/verify-email', { replace: true, state });
    } catch (e) {
      setBusy(false);
      // better-auth's codes: sign-up is its route (Quick-Chess/QuickChess_Backend#131).
      if (!(e instanceof ApiError)) {
        setError(toUserMessage(e));
      } else if (e.code === 'USERNAME_IS_ALREADY_TAKEN') {
        setFieldErrors({ username: e.message });
      } else if (e.code === 'USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL') {
        setFieldErrors({ email: e.message });
      } else if (e.code === 'PASSWORD_TOO_LONG') {
        setFieldErrors({ password: e.message });
      } else if (e.code === 'VALIDATION_ERROR') {
        setFieldErrors(e.fieldErrors);
      } else {
        setError(toUserMessage(e));
      }
    }
  }

  const keepReturnTo: ReturnTo = { from: returnTo };
  const gameId = invitedGameId(returnTo);

  return (
    <AuthCard title="Sign up">
      {gameId && (
        <InviteNote gameId={gameId}>It opens as soon as your email is verified.</InviteNote>
      )}
      <form onSubmit={onSubmit} className="space-y-4" noValidate>
        <Field
          id="username"
          label="Username"
          autoComplete="username"
          value={username}
          onChange={(e) => setUsername(e.target.value)}
          error={fieldErrors.username}
          required
        />
        <Field
          id="email"
          label="Email"
          type="email"
          autoComplete="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          error={fieldErrors.email}
          required
        />
        <Field
          id="password"
          label="Password (at least 8 characters)"
          type="password"
          autoComplete="new-password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          error={fieldErrors.password}
          required
        />
        <Field
          id="confirm"
          label="Repeat password"
          type="password"
          autoComplete="new-password"
          value={confirm}
          onChange={(e) => setConfirm(e.target.value)}
          error={fieldErrors.confirm}
          required
        />
        <Alert tone="error">{error}</Alert>
        <Button type="submit" variant="primary" fullWidth busy={busy}>
          {busy ? 'Creating account…' : 'Create account'}
        </Button>
      </form>

      <p className="text-center text-sm text-stone-400">
        Already have an account?{' '}
        <Link to="/" state={keepReturnTo} className="text-amber-400 underline">
          Log in
        </Link>
      </p>
    </AuthCard>
  );
}
