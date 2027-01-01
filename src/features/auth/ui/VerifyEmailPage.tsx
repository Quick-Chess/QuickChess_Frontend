/**
 * Enter the 6-digit code sent to a new account's email (GitHub issue #215). Opened after sign-up and
 * after logging in to an account that isn't verified yet; the backend has already sent the code,
 * so this page only sends one when Resend is pressed. The right code also logs the player in.
 */
import { useState, type FormEvent } from 'react';
import { Link, Navigate, useLocation } from 'react-router';
import { AuthCard } from './AuthCard.tsx';
import { authApi } from '../api/authApi.ts';
import { SessionPending } from '../session/SessionPending.tsx';
import {
  isSessionPending,
  useReturnTo,
  useSession,
  type ReturnTo,
  type VerifyEmailState,
} from '../session/session.ts';
import { ApiError } from '../../../shared/api/index.ts';
import { toUserMessage } from '../../../shared/lib/errors.ts';
import { Alert, Button, Field } from '../../../shared/ui/index.ts';

const CODE_LENGTH = 6;

/** The backend allows 3 tries and 3 new codes a minute; its 429 has no code of its own. */
function describeError(error: unknown): string {
  return error instanceof ApiError && error.status === 429
    ? 'Too many tries. Wait a minute, then try again.'
    : toUserMessage(error);
}

export default function VerifyEmailPage() {
  const { session, verifyEmail } = useSession();
  const returnTo = useReturnTo();
  const email = (useLocation().state as Partial<VerifyEmailState> | null)?.email;

  const [code, setCode] = useState('');
  const [busy, setBusy] = useState<'verify' | 'resend'>();
  const [error, setError] = useState<string>();
  const [resent, setResent] = useState(false);

  if (isSessionPending(session)) return <SessionPending />;
  if (session.kind !== 'none') return <Navigate to={returnTo} replace />;
  // Opened by its address: whose email isn't known. Logging in leads back here.
  if (!email) return <Navigate to="/" replace />;

  async function run(action: 'verify' | 'resend', call: () => Promise<void>) {
    setBusy(action);
    setError(undefined);
    setResent(false);
    try {
      await call();
    } catch (e) {
      setError(describeError(e));
    } finally {
      setBusy(undefined);
    }
  }

  function onSubmit(event: FormEvent) {
    event.preventDefault();
    if (!email) return;
    if (code.length !== CODE_LENGTH) {
      setResent(false);
      setError('Enter the 6-digit code from the email.');
      return;
    }
    // Then the session is a user: the <Navigate> above takes the player on.
    void run('verify', () => verifyEmail(email, code));
  }

  function onResend() {
    if (!email) return;
    void run('resend', async () => {
      await authApi.resendCode(email);
      setCode('');
      setResent(true);
    });
  }

  const keepReturnTo: ReturnTo = { from: returnTo };

  return (
    <AuthCard title="Verify your email">
      <p className="text-center text-sm text-ink-muted">
        We sent a 6-digit code to <strong className="break-all">{email}</strong>. It works for 10
        minutes. Can't find it? Check your spam folder.
      </p>
      <form onSubmit={onSubmit} className="space-y-4" noValidate>
        <Field
          id="code"
          label="Verification code"
          inputMode="numeric"
          autoComplete="one-time-code"
          value={code}
          // Only digits, so a pasted "123 456" works too.
          onChange={(e) => setCode(e.target.value.replace(/\D/g, '').slice(0, CODE_LENGTH))}
          required
        />
        <Alert tone="error">{error}</Alert>
        {resent && <Alert tone="accent">New code sent. The earlier one no longer works.</Alert>}
        <Button
          type="submit"
          variant="primary"
          fullWidth
          busy={busy === 'verify'}
          disabled={busy !== undefined}
        >
          {busy === 'verify' ? 'Verifying…' : 'Verify email'}
        </Button>
        <Button
          variant="secondary"
          fullWidth
          busy={busy === 'resend'}
          disabled={busy !== undefined}
          onClick={onResend}
        >
          {busy === 'resend' ? 'Sending…' : 'Resend code'}
        </Button>
      </form>
      <p className="text-center text-sm text-stone-400">
        <Link to="/" state={keepReturnTo} className="text-amber-400 underline">
          Back to log in
        </Link>
      </p>
    </AuthCard>
  );
}
