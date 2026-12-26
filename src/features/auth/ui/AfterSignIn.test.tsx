/**
 * After signing in (frontend #163): a shared game link you came with; else your own game if you
 * have one (GET /me/game), waiting or being played; else the lobby.
 */
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it } from 'vitest';
import {
  ALICE_USER,
  BOB,
  errorBody,
  fakeBackend,
  renderApp,
  useFakeWebSocket,
  type FakeResponse,
} from '../../../test/helpers.tsx';

const SIGN_IN_USERNAME = '/api/auth/sign-in/username';

beforeEach(() => {
  useFakeWebSocket();
});

/** alice logs in; GET /me/game answers `current`. */
function backend(current: FakeResponse) {
  let loggedIn = false;
  return fakeBackend(({ method, path }) => {
    if (method === 'POST' && path === SIGN_IN_USERNAME) {
      loggedIn = true;
      return { status: 200, body: { redirect: false, user: ALICE_USER } };
    }
    if (path === '/me' && loggedIn) return { status: 200, body: { user: ALICE_USER } };
    if (path === '/me') return { status: 401, body: errorBody('INVALID_TOKEN', 'Invalid') };
    if (path === '/me/game') return current;
    return undefined;
  });
}

const summary = (status: 'waiting' | 'active') => ({
  status: 200,
  body: {
    gameId: 'Mine2345',
    status,
    yourColor: 'white',
    opponent: status === 'active' ? BOB : null,
    movesPlayed: 3,
    createdAt: '2026-12-01T09:50:00.000Z',
  },
});

async function logIn(path = '/') {
  const user = userEvent.setup();
  const rendered = renderApp(path);
  await user.type(await screen.findByLabelText('Username or email'), 'alice');
  await user.type(screen.getByLabelText('Password'), 'correct horse');
  await user.click(screen.getByRole('button', { name: 'Log in' }));
  return rendered;
}

describe('after logging in', () => {
  it.each(['waiting', 'active'] as const)(
    'a game %s → that game, not the lobby',
    async (status) => {
      backend(summary(status));
      const { router } = await logIn();

      await waitFor(() => expect(router.state.location.pathname).toBe('/game/Mine2345'));
    },
  );

  it('no game → the lobby', async () => {
    backend({ status: 200, body: null });
    const { router } = await logIn();

    expect(await screen.findByRole('heading', { name: 'Lobby' })).toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/lobby');
  });

  it('GET /me/game fails → the lobby anyway', async () => {
    backend({ status: 500, body: errorBody('INTERNAL_ERROR', 'Something went wrong') });
    const { router } = await logIn();

    await waitFor(() => expect(router.state.location.pathname).toBe('/lobby'));
  });

  it('a shared game link wins: that game, without asking for yours', async () => {
    const requests = backend(summary('active'));
    const { router } = await logIn('/game/Thrs2345');

    await waitFor(() => expect(router.state.location.pathname).toBe('/game/Thrs2345'));
    expect(requests.some((r) => r.path === '/me/game')).toBe(false);
  });
});
