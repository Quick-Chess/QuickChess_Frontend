/**
 * One game per player (frontend #163; backend #175 and #207): the popup that leads to your game
 * when the server refuses with 409 GAME_IN_PROGRESS (the lobby's Create and Join, a shared game
 * link) or closes a spectator's connection with 4431. The popup never ends the other game.
 */
import { act, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  ALICE,
  ALICE_USER,
  BOB,
  errorBody,
  fakeBackend,
  FakeWebSocket,
  lastSocket,
  renderApp,
  sampleGame,
  useFakeWebSocket,
  type FakeResponse,
  type SentRequest,
} from '../../../test/helpers.tsx';

beforeEach(() => {
  useFakeWebSocket();
});
afterEach(() => {
  vi.useRealTimers();
});

const MINE = 'Mine2345';
const inProgress = (status: 'waiting' | 'active'): FakeResponse => ({
  status: 409,
  body: errorBody('GAME_IN_PROGRESS', 'You already have a game: finish or cancel it first', {
    gameId: MINE,
    status,
  }),
});
const mySummary = (status: 'waiting' | 'active') => ({
  gameId: MINE,
  status,
  yourColor: 'white',
  opponent: status === 'active' ? BOB : null,
  movesPlayed: 0,
  createdAt: '2026-12-01T09:50:00.000Z',
});

/** carol is signed in; `answer` answers first; `/me/game` is `current`. */
function backend(
  answer: (request: SentRequest) => FakeResponse | undefined,
  current: ReturnType<typeof mySummary> | null = null,
) {
  return fakeBackend((request) => {
    const answered = answer(request);
    if (answered) return answered;
    if (request.path === '/me')
      return { status: 200, body: { user: { ...ALICE_USER, username: 'carol' } } };
    if (request.path === '/me/game') return { status: 200, body: current };
    return undefined;
  });
}

const popup = (name: string) => screen.findByRole('alertdialog', { name });

describe('the lobby', () => {
  it('Create game with a game waiting → "Switch to it" opens your game', async () => {
    backend((r) =>
      r.method === 'POST' && r.path === '/games' ? inProgress('waiting') : undefined,
    );
    const user = userEvent.setup();
    const { router } = renderApp('/lobby');

    await user.click(await screen.findByRole('button', { name: 'Create game' }));
    const dialog = await popup('You already have a game waiting for an opponent');
    expect(dialog).toHaveTextContent('cancel it on its page first');
    await user.click(within(dialog).getByRole('button', { name: 'Switch to it' }));

    await waitFor(() => expect(router.state.location.pathname).toBe(`/game/${MINE}`));
  });

  it('Join game with a game in progress → the popup; "Not now" closes it and stays in the lobby', async () => {
    const requests = backend((r) =>
      r.method === 'POST' && r.path === '/games/Thrs2345/join' ? inProgress('active') : undefined,
    );
    const user = userEvent.setup();
    const { router } = renderApp('/lobby');

    await user.type(await screen.findByLabelText('Game ID or link'), 'Thrs2345');
    await user.click(screen.getByRole('button', { name: 'Join game' }));
    const dialog = await popup('You have a game in progress');
    await user.click(within(dialog).getByRole('button', { name: 'Not now' }));

    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/lobby');
    // Only a way to your game: nothing ends it.
    expect(requests.some((r) => r.method === 'DELETE' || r.path.endsWith('/resign'))).toBe(false);
  });
});

describe('a shared game link while you have a game', () => {
  it('GET /games/:id → 409: the popup, "Go back to it"; no connection to the other game', async () => {
    backend((r) =>
      r.method === 'GET' && r.path === '/games/Thrs2345' ? inProgress('active') : undefined,
    );
    const user = userEvent.setup();
    const { router } = renderApp('/game/Thrs2345');

    const dialog = await popup('You have a game in progress');
    expect(
      screen.getByText(/You have a game of your own, so you can't watch this one/),
    ).toBeInTheDocument();
    expect(FakeWebSocket.instances).toHaveLength(0);
    await user.click(within(dialog).getByRole('button', { name: 'Go back to it' }));

    await waitFor(() => expect(router.state.location.pathname).toBe(`/game/${MINE}`));
  });

  it('"Not now" keeps the page, with a link to your game and one to the lobby', async () => {
    backend((r) =>
      r.method === 'GET' && r.path === '/games/Thrs2345' ? inProgress('waiting') : undefined,
    );
    const user = userEvent.setup();
    renderApp('/game/Thrs2345');

    const dialog = await popup('You already have a game waiting for an opponent');
    await user.click(within(dialog).getByRole('button', { name: 'Not now' }));

    expect(screen.getByRole('link', { name: 'Go to your game' })).toHaveAttribute(
      'href',
      `/game/${MINE}`,
    );
    expect(screen.getByRole('link', { name: 'Go to the lobby' })).toHaveAttribute('href', '/lobby');
  });

  it("an older server's 404, then the join → 409: the same popup", async () => {
    backend((r) => {
      if (r.method === 'GET' && r.path === '/games/Thrs2345')
        return { status: 404, body: errorBody('GAME_NOT_FOUND', 'Game not found') };
      if (r.method === 'POST' && r.path === '/games/Thrs2345/join') return inProgress('active');
      return undefined;
    });
    renderApp('/game/Thrs2345');

    expect(await popup('You have a game in progress')).toBeInTheDocument();
  });
});

describe('watching, then the server closes with 4431 (you started a game elsewhere)', () => {
  it('the spectator view gives way to the popup for your game; no reconnect', async () => {
    let current: ReturnType<typeof mySummary> | null = null;
    fakeBackend((request) => {
      if (request.path === '/me')
        return { status: 200, body: { user: { ...ALICE_USER, username: 'carol' } } };
      if (request.path === '/me/game') return { status: 200, body: current };
      if (request.method === 'GET' && request.path === '/games/AbCd2345') {
        const game = sampleGame({ visibility: 'public', white: ALICE, black: BOB });
        return { status: 200, body: { ...game, role: 'spectator', yourColor: null } };
      }
      return undefined;
    });
    const user = userEvent.setup();
    const { router } = renderApp('/game/AbCd2345');
    await waitFor(() => expect(FakeWebSocket.instances).not.toHaveLength(0));
    const socket = lastSocket();
    act(() => socket.open());
    act(() => socket.receive({ type: 'authenticated', player: { name: 'carol' } }));

    current = mySummary('active');
    act(() => socket.drop(4431, 'You are playing another game'));

    const dialog = await popup('You have a game in progress');
    expect(FakeWebSocket.instances).toHaveLength(1);
    await user.click(within(dialog).getByRole('button', { name: 'Go back to it' }));
    await waitFor(() => expect(router.state.location.pathname).toBe(`/game/${MINE}`));
  });

  it('your game is already over by then: no popup, only the way to the lobby', async () => {
    backend((request) => {
      if (request.method === 'GET' && request.path === '/games/AbCd2345') {
        const game = sampleGame({ visibility: 'public', white: ALICE, black: BOB });
        return { status: 200, body: { ...game, role: 'spectator', yourColor: null } };
      }
      return undefined;
    });
    renderApp('/game/AbCd2345');
    await waitFor(() => expect(FakeWebSocket.instances).not.toHaveLength(0));
    const socket = lastSocket();
    act(() => socket.open());
    act(() => socket.drop(4431, 'You are playing another game'));

    expect(await screen.findByRole('link', { name: 'Go to the lobby' })).toBeInTheDocument();
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Go to your game' })).not.toBeInTheDocument();
  });
});
