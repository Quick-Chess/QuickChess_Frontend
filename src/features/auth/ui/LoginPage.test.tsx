/**
 * F1: log in, sign up, staying logged in, and being sent to the login screen
 * (and back) when a page needs a player.
 */
import { act, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  ALICE_USER,
  authErrorBody,
  errorBody,
  fakeBackend,
  renderApp,
  sampleGame,
  useFakeWebSocket,
  type SentRequest,
  findGamePage,
} from '../../../test/helpers.tsx';

/** better-auth's routes on the backend (Quick-Chess/QuickChess_Backend#131). */
const SIGN_IN_USERNAME = '/api/auth/sign-in/username';
const SIGN_IN_EMAIL = '/api/auth/sign-in/email';
const SIGN_UP = '/api/auth/sign-up/email';
const VERIFY = '/api/auth/email-otp/verify-email';
const SIGN_OUT = '/api/auth/sign-out';

/** Stands in for the browser's session cookie: set by logging in or verifying the email, cleared by logging out. */
let loggedIn = false;

/** A successful sign-up: a code is emailed, no session yet (#215). */
const signedUp = () => ({ status: 200, body: { user: ALICE_USER } });

/** The right code: the server sets the session cookie. */
function verified() {
  loggedIn = true;
  return { status: 200, body: { status: true, user: ALICE_USER } };
}

/** On the verify page: type the code and send it. */
async function enterCode(user: ReturnType<typeof userEvent.setup>) {
  await user.type(await screen.findByLabelText('Verification code'), '123456');
  await user.click(screen.getByRole('button', { name: 'Verify email' }));
}

/** The usual answers: login works for alice / "correct horse". */
function backend(request: SentRequest) {
  const { method, path, body } = request;
  if (method === 'POST' && path === SIGN_IN_USERNAME) {
    const { username, password } = body as { username: string; password: string };
    if (username !== 'alice' || password !== 'correct horse') {
      return {
        status: 401,
        body: authErrorBody('INVALID_USERNAME_OR_PASSWORD', 'Invalid username or password'),
      };
    }
    loggedIn = true;
    return { status: 200, body: { redirect: false, user: ALICE_USER } };
  }
  if (method === 'POST' && path === SIGN_OUT) {
    loggedIn = false;
    return { status: 200, body: { success: true } };
  }
  if (path === '/me' && loggedIn) return { status: 200, body: { user: ALICE_USER } };
  if (path === '/me') return { status: 401, body: errorBody('INVALID_TOKEN', 'Invalid') };
  if (path === '/me/game') return { status: 200, body: null };
  return undefined;
}

beforeEach(() => {
  loggedIn = false;
  useFakeWebSocket(); // a game page must never reach a real server
});

describe('log in', () => {
  it('a correct login (sent with cookies, so the session cookie is kept) → the lobby', async () => {
    const requests = fakeBackend(backend);
    const user = userEvent.setup();
    renderApp('/');

    await user.type(await screen.findByLabelText('Username or email'), 'alice');
    await user.type(screen.getByLabelText('Password'), 'correct horse');
    await user.click(screen.getByRole('button', { name: 'Log in' }));

    expect(await screen.findByRole('heading', { name: 'Lobby' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Log out' })).toBeInTheDocument();
    expect(requests.find((r) => r.path === SIGN_IN_USERNAME)?.withCookies).toBe(true);
  });

  it('with a game in progress → the lobby, not the game; the game is at the top to continue (#163)', async () => {
    fakeBackend((request) =>
      request.path === '/me/game' && loggedIn
        ? {
            status: 200,
            body: {
              gameId: 'Live2345',
              bot: null,
              takebacks: 0,
              status: 'active',
              yourColor: 'white',
              opponent: { name: 'bob' },
              movesPlayed: 8,
              createdAt: '2026-12-01T09:50:00.000Z',
            },
          }
        : backend(request),
    );
    const user = userEvent.setup();
    const { router } = renderApp('/');

    await user.type(await screen.findByLabelText('Username or email'), 'alice');
    await user.type(screen.getByLabelText('Password'), 'correct horse');
    await user.click(screen.getByRole('button', { name: 'Log in' }));

    expect(await screen.findByRole('heading', { name: 'Lobby' })).toBeInTheDocument();
    const card = await screen.findByRole('link', { name: /Continue/ });
    expect(card).toHaveAttribute('href', '/game/Live2345');
    expect(card).toHaveTextContent('In progress · 8 moves');
    expect(router.state.location.pathname).toBe('/lobby');
  });

  it("a wrong password → the server's message, still on the login screen", async () => {
    fakeBackend(backend);
    const user = userEvent.setup();
    renderApp('/');

    await user.type(await screen.findByLabelText('Username or email'), 'alice');
    await user.type(screen.getByLabelText('Password'), 'wrong');
    await user.click(screen.getByRole('button', { name: 'Log in' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('Invalid username or password');
    expect(screen.getByRole('heading', { name: 'Log in' })).toBeInTheDocument();
  });

  it('the email is not verified yet → the verify page for it; the right code → the lobby (#215)', async () => {
    const requests = fakeBackend((request) => {
      if (request.path === SIGN_IN_USERNAME) {
        return {
          status: 403,
          body: authErrorBody('EMAIL_NOT_VERIFIED', 'Email not verified', {
            email: 'alice@example.com',
          }),
        };
      }
      if (request.path === VERIFY) return verified();
      return backend(request);
    });
    const user = userEvent.setup();
    renderApp('/');

    await user.type(await screen.findByLabelText('Username or email'), 'alice');
    await user.type(screen.getByLabelText('Password'), 'correct horse');
    await user.click(screen.getByRole('button', { name: 'Log in' }));

    expect(await screen.findByText('alice@example.com')).toBeInTheDocument();
    await enterCode(user);
    expect(await screen.findByRole('heading', { name: 'Lobby' })).toBeInTheDocument();
    expect(requests.find((r) => r.path === VERIFY)?.body).toMatchObject({
      email: 'alice@example.com',
    });
  });

  it('server down when logging in → a clear message', async () => {
    fakeBackend(backend); // the page opens while the server is up…
    const user = userEvent.setup();
    renderApp('/');
    const usernameField = await screen.findByLabelText('Username or email');
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('Failed to fetch'))); // …then down

    await user.type(usernameField, 'alice');
    await user.type(screen.getByLabelText('Password'), 'x');
    await user.click(screen.getByRole('button', { name: 'Log in' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('Cannot reach the server');
  });
});

describe('an earlier session', () => {
  it('still valid → straight to the lobby', async () => {
    fakeBackend(backend);
    loggedIn = true;
    renderApp('/');

    expect(await screen.findByRole('heading', { name: 'Lobby' })).toBeInTheDocument();
  });

  it('rejected by the server (expired) → login screen', async () => {
    fakeBackend(backend);
    renderApp('/lobby');

    expect(await screen.findByRole('heading', { name: 'Log in' })).toBeInTheDocument();
  });

  it('server unreachable → "try again", not the login screen; once it answers → the lobby', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('Failed to fetch')));
    const user = userEvent.setup();
    renderApp('/');

    expect(await screen.findByRole('alert')).toHaveTextContent('Cannot reach the server');
    expect(screen.queryByRole('heading', { name: 'Log in' })).not.toBeInTheDocument();

    fakeBackend(backend);
    loggedIn = true;
    await user.click(screen.getByRole('button', { name: 'Try again' }));
    expect(await screen.findByRole('heading', { name: 'Lobby' })).toBeInTheDocument();
  });

  it('server unreachable → asks again by itself after 5 s, with a countdown', async () => {
    // Fake timers that still run on their own, so the page's own waits keep working.
    vi.useFakeTimers({ shouldAdvanceTime: true });
    try {
      vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('Failed to fetch')));
      renderApp('/');
      expect(await screen.findByRole('alert')).toHaveTextContent('Cannot reach the server');
      expect(screen.getByText('Trying again in 5 s…')).toBeInTheDocument();

      fakeBackend(backend);
      loggedIn = true;
      await act(async () => {
        await vi.advanceTimersByTimeAsync(5000);
      });
      // GET /me, then the lobby and its lists: give a loaded test machine more than 1 s.
      expect(
        await screen.findByRole('heading', { name: 'Lobby' }, { timeout: 3000 }),
      ).toBeInTheDocument();
    } finally {
      vi.useRealTimers();
    }
  });

  it('server unreachable → asks again at once when the connection comes back', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('Failed to fetch')));
    renderApp('/');
    expect(await screen.findByRole('alert')).toHaveTextContent('Cannot reach the server');

    fakeBackend(backend);
    loggedIn = true;
    act(() => {
      window.dispatchEvent(new Event('online'));
    });
    // GET /me, then the lobby and its lists: give a loaded test machine more than 1 s.
    expect(
      await screen.findByRole('heading', { name: 'Lobby' }, { timeout: 3000 }),
    ).toBeInTheDocument();
  });
});

describe('pages that need a player', () => {
  it('a game link while logged out → login, then back to that game', async () => {
    const requests = fakeBackend((request) => {
      if (request.method === 'GET' && request.path === '/games/AbCd2345') {
        return { status: 200, body: { ...sampleGame(), yourColor: 'white' } };
      }
      return backend(request);
    });
    const user = userEvent.setup();
    renderApp('/game/AbCd2345');

    await user.type(await screen.findByLabelText('Username or email'), 'alice');
    await user.type(screen.getByLabelText('Password'), 'correct horse');
    await user.click(screen.getByRole('button', { name: 'Log in' }));

    expect(await findGamePage('AbCd2345')).toBeInTheDocument();
    expect(requests.some((r) => r.path === '/games/AbCd2345')).toBe(true);
  });

  it('a game link while logged out → the login screen says you were invited', async () => {
    fakeBackend(backend);
    renderApp('/game/AbCd2345');

    expect(await screen.findByText(/You've been invited to game/)).toHaveTextContent(
      "You've been invited to game AbCd2345. Log in or sign up to join it.",
    );
  });

  it('no invite note on the plain login screen', async () => {
    fakeBackend(backend);
    renderApp('/');

    await screen.findByRole('heading', { name: 'Log in' });
    expect(screen.queryByText(/invited/)).not.toBeInTheDocument();
  });

  it('any other page while logged out (e.g. a replay) → login, then the lobby', async () => {
    fakeBackend(backend);
    const user = userEvent.setup();
    renderApp('/past-games/AbCd2345');

    await user.type(await screen.findByLabelText('Username or email'), 'alice');
    expect(screen.queryByText(/invited/)).not.toBeInTheDocument();
    await user.type(screen.getByLabelText('Password'), 'correct horse');
    await user.click(screen.getByRole('button', { name: 'Log in' }));

    expect(await screen.findByRole('heading', { name: 'Lobby' })).toBeInTheDocument();
  });

  it('logging out → the login screen; logging in again → the lobby, not the old page', async () => {
    const requests = fakeBackend(backend);
    loggedIn = true;
    const user = userEvent.setup();
    renderApp('/lobby');

    await user.click(await screen.findByRole('button', { name: 'Log out' }));
    expect(await screen.findByRole('heading', { name: 'Log in' })).toBeInTheDocument();
    expect(requests.some((r) => r.method === 'POST' && r.path === SIGN_OUT)).toBe(true);

    await user.type(screen.getByLabelText('Username or email'), 'alice');
    await user.type(screen.getByLabelText('Password'), 'correct horse');
    await user.click(screen.getByRole('button', { name: 'Log in' }));
    expect(await screen.findByRole('heading', { name: 'Lobby' })).toBeInTheDocument();
  });
});

describe('sign up', () => {
  async function fillSignup(fields: { password?: string; confirm?: string } = {}) {
    const user = userEvent.setup();
    renderApp('/signup');
    await user.type(await screen.findByLabelText('Username'), 'alice');
    await user.type(screen.getByLabelText('Email'), 'alice@example.com');
    await user.type(screen.getByLabelText(/^Password/), fields.password ?? 'correct horse');
    await user.type(screen.getByLabelText('Repeat password'), fields.confirm ?? 'correct horse');
    await user.click(screen.getByRole('button', { name: 'Create account' }));
  }

  it('success → the verify page; the right code → the lobby, logged in (#215)', async () => {
    const requests = fakeBackend((request) => {
      if (request.path === SIGN_UP) return signedUp();
      if (request.path === VERIFY) return verified();
      return backend(request);
    });

    await fillSignup();

    expect(await screen.findByRole('heading', { name: 'Verify your email' })).toBeInTheDocument();
    expect(screen.getByText('alice@example.com')).toBeInTheDocument();
    await enterCode(userEvent.setup());

    expect(await screen.findByRole('heading', { name: 'Lobby' })).toBeInTheDocument();
    expect(requests.find((r) => r.path === VERIFY)?.body).toEqual({
      email: 'alice@example.com',
      otp: '123456',
    });
    expect(requests.find((r) => r.path === SIGN_UP)?.body).toEqual({
      username: 'alice',
      email: 'alice@example.com',
      password: 'correct horse',
      name: 'alice',
    });
  });

  it('no invite note without a game link', async () => {
    fakeBackend(backend);
    renderApp('/signup');

    await screen.findByRole('heading', { name: 'Sign up' });
    expect(screen.queryByText(/invited/)).not.toBeInTheDocument();
  });

  it('passwords that differ → shown at once, nothing sent', async () => {
    const requests = fakeBackend(backend);

    await fillSignup({ confirm: 'something else' });

    expect(await screen.findByText('The passwords do not match')).toBeInTheDocument();
    expect(requests.some((r) => r.path === SIGN_UP)).toBe(false);
  });

  it("the server's problems are shown next to the fields", async () => {
    fakeBackend((request) =>
      request.path === SIGN_UP
        ? {
            status: 400,
            body: authErrorBody('VALIDATION_ERROR', 'Invalid', [
              { path: 'password', message: 'Password must be at least 8 characters' },
            ]),
          }
        : backend(request),
    );

    await fillSignup({ password: 'short', confirm: 'short' });

    expect(await screen.findByText('Password must be at least 8 characters')).toBeInTheDocument();
    expect(screen.getByLabelText(/^Password/)).toHaveAttribute('aria-invalid', 'true');
  });

  describe('from a game link (a first-time visitor)', () => {
    /** Open the game link logged out, then follow "Sign up". */
    async function toSignupFromInvite(user: ReturnType<typeof userEvent.setup>) {
      renderApp('/game/AbCd2345');
      await user.click(await screen.findByRole('link', { name: 'Sign up' }));
      await screen.findByRole('heading', { name: 'Sign up' });
    }

    const joinAnswers = (request: SentRequest) => {
      if (request.path === SIGN_UP) return signedUp();
      if (request.path === VERIFY) return verified();
      if (request.method === 'GET' && request.path === '/games/AbCd2345') {
        return { status: 200, body: { ...sampleGame(), yourColor: 'black' } };
      }
      return backend(request);
    };

    it('the sign-up form keeps the invite; creating and verifying the account → that game', async () => {
      const requests = fakeBackend(joinAnswers);
      const user = userEvent.setup();
      await toSignupFromInvite(user);

      expect(screen.getByText(/You've been invited to game/)).toHaveTextContent(
        'It opens as soon as your email is verified.',
      );
      await user.type(screen.getByLabelText('Username'), 'alice');
      await user.type(screen.getByLabelText('Email'), 'alice@example.com');
      await user.type(screen.getByLabelText(/^Password/), 'correct horse');
      await user.type(screen.getByLabelText('Repeat password'), 'correct horse');
      await user.click(screen.getByRole('button', { name: 'Create account' }));
      await enterCode(user);

      expect(await findGamePage('AbCd2345')).toBeInTheDocument();
      expect(requests.find((r) => r.path === '/games/AbCd2345')?.withCookies).toBe(true);
    });
  });

  it('a taken username → shown under the username', async () => {
    fakeBackend((request) =>
      request.path === SIGN_UP
        ? {
            status: 400,
            body: authErrorBody(
              'USERNAME_IS_ALREADY_TAKEN',
              'Username is already taken. Please try another.',
            ),
          }
        : backend(request),
    );

    await fillSignup();

    await waitFor(() =>
      expect(screen.getByLabelText('Username')).toHaveAttribute('aria-invalid', 'true'),
    );
    expect(screen.getByText('Username is already taken. Please try another.')).toBeInTheDocument();
  });

  it.each([
    [
      'an email already used',
      422,
      'USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL',
      'User already exists. Use another email.',
      'Email',
    ],
    ['a password too long', 400, 'PASSWORD_TOO_LONG', 'Password too long', /^Password/],
  ])('%s → shown under its field', async (_case, status, code, message, label) => {
    fakeBackend((request) =>
      request.path === SIGN_UP ? { status, body: authErrorBody(code, message) } : backend(request),
    );

    await fillSignup();

    await waitFor(() =>
      expect(screen.getByLabelText(label)).toHaveAttribute('aria-invalid', 'true'),
    );
    expect(screen.getByText(message)).toBeInTheDocument();
    // Only that field: nothing under Username, and still on the sign-up screen.
    expect(screen.getByLabelText('Username')).not.toHaveAttribute('aria-invalid', 'true');
    expect(screen.getByRole('heading', { name: 'Sign up' })).toBeInTheDocument();
  });
});

describe('log in by email', () => {
  it("an email (any case) → better-auth's email route, lowercased → the lobby", async () => {
    const requests = fakeBackend((request) => {
      if (request.method === 'POST' && request.path === SIGN_IN_EMAIL) {
        const { email, password } = request.body as { email: string; password: string };
        if (email === 'alice@example.com' && password === 'correct horse') {
          loggedIn = true;
          return { status: 200, body: { redirect: false, user: ALICE_USER } };
        }
        return {
          status: 401,
          body: authErrorBody('INVALID_EMAIL_OR_PASSWORD', 'Invalid email or password'),
        };
      }
      if (request.path === SIGN_IN_USERNAME) return { status: 404 }; // must not be used
      return backend(request);
    });
    const user = userEvent.setup();
    renderApp('/');

    await user.type(await screen.findByLabelText('Username or email'), 'Alice@Example.com');
    await user.type(screen.getByLabelText('Password'), 'correct horse');
    await user.click(screen.getByRole('button', { name: 'Log in' }));

    expect(await screen.findByRole('heading', { name: 'Lobby' })).toBeInTheDocument();
    expect(requests.find((r) => r.path === SIGN_IN_EMAIL)?.body).toEqual({
      email: 'alice@example.com',
      password: 'correct horse',
    });
    expect(requests.some((r) => r.path === SIGN_IN_USERNAME)).toBe(false);
  });
});
