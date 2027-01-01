/**
 * The page where a new account enters the code from its email (GitHub issue #215). Arriving from
 * sign-up and from login, and going on to the lobby or the game: LoginPage.test.tsx.
 */
import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import {
  authErrorBody,
  errorBody,
  fakeBackend,
  renderApp,
  type SentRequest,
} from '../../../test/helpers.tsx';

const VERIFY = '/api/auth/email-otp/verify-email';
const RESEND = '/api/auth/email-otp/send-verification-otp';
const VERIFY_PAGE = { pathname: '/verify-email', state: { email: 'alice@example.com' } };

type Answer = { status: number; body?: unknown };

/** Nobody is signed in; the two verification routes answer as given. */
function backend({ verify, resend }: { verify?: Answer; resend?: Answer } = {}) {
  return fakeBackend((request) => {
    if (request.path === VERIFY) return verify;
    if (request.path === RESEND) return resend;
    if (request.path === '/me') return { status: 401, body: errorBody('MISSING_TOKEN', 'No') };
    return undefined;
  });
}

const sentTo = (requests: SentRequest[], path: string) => requests.filter((r) => r.path === path);

const codeField = () => screen.findByLabelText('Verification code');
const press = (user: ReturnType<typeof userEvent.setup>, name: string) =>
  user.click(screen.getByRole('button', { name }));

describe('the verify page', () => {
  it('opening it sends nothing: the backend has already sent the code', async () => {
    const requests = backend();
    renderApp(VERIFY_PAGE);

    expect(await screen.findByText('alice@example.com')).toBeInTheDocument();
    expect(sentTo(requests, RESEND)).toEqual([]);
    expect(sentTo(requests, VERIFY)).toEqual([]);
  });

  it('opened by its address (no email known) → the login screen', async () => {
    backend();
    renderApp('/verify-email');

    expect(await screen.findByRole('heading', { name: 'Log in' })).toBeInTheDocument();
  });

  it('a pasted "123 456" becomes 123456', async () => {
    backend();
    const user = userEvent.setup();
    renderApp(VERIFY_PAGE);

    await user.click(await codeField());
    await user.paste('123 456');

    expect(await codeField()).toHaveValue('123456');
  });

  it('fewer than 6 digits → told so, nothing sent', async () => {
    const requests = backend();
    const user = userEvent.setup();
    renderApp(VERIFY_PAGE);

    await user.type(await codeField(), '123');
    await press(user, 'Verify email');

    expect(await screen.findByRole('alert')).toHaveTextContent('Enter the 6-digit code');
    expect(sentTo(requests, VERIFY)).toEqual([]);
  });

  it.each([
    ['a wrong code', 400, authErrorBody('INVALID_OTP', 'Invalid OTP'), "That code isn't right"],
    ['an expired code', 400, authErrorBody('OTP_EXPIRED', 'OTP expired'), 'has expired'],
    [
      '3 wrong tries',
      403,
      authErrorBody('TOO_MANY_ATTEMPTS', 'Too many attempts'),
      'Too many wrong tries',
    ],
    // better-auth's limiter answers with a message only, no code.
    ['too many requests', 429, { message: 'Too many requests.' }, 'Wait a minute'],
  ])('%s → a clear message, still on the page', async (_case, status, body, text) => {
    backend({ verify: { status, body } });
    const user = userEvent.setup();
    renderApp(VERIFY_PAGE);

    await user.type(await codeField(), '123456');
    await press(user, 'Verify email');

    expect(await screen.findByRole('alert')).toHaveTextContent(text);
    expect(screen.getByRole('heading', { name: 'Verify your email' })).toBeInTheDocument();
  });

  it('Resend → a new code for this email, the field emptied, and a note', async () => {
    const requests = backend({ resend: { status: 200, body: { success: true } } });
    const user = userEvent.setup();
    renderApp(VERIFY_PAGE);

    await user.type(await codeField(), '123');
    await press(user, 'Resend code');

    expect(await screen.findByText(/New code sent/)).toBeInTheDocument();
    expect(await codeField()).toHaveValue('');
    expect(sentTo(requests, RESEND).map((r) => r.body)).toEqual([
      { email: 'alice@example.com', type: 'email-verification' },
    ]);
  });

  it('Resend refused by the limit → "wait a minute", no "new code sent"', async () => {
    backend({ resend: { status: 429, body: { message: 'Too many requests.' } } });
    const user = userEvent.setup();
    renderApp(VERIFY_PAGE);

    await codeField();
    await press(user, 'Resend code');

    expect(await screen.findByRole('alert')).toHaveTextContent('Wait a minute');
    expect(screen.queryByText(/New code sent/)).not.toBeInTheDocument();
  });
});
