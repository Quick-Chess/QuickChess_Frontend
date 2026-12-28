/**
 * Play (frontend #202, Quick-Chess/QuickChess_Backend#242): the lobby's Play button, the searching
 * screen (countdown, "Cancel search" once connected), being matched, a search that found nobody
 * (4001) or was lost, and "Cancel game" on a private game waiting for its friend.
 */
import { act, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it } from 'vitest';
import {
  ALICE,
  ALICE_USER,
  BOB,
  errorBody,
  fakeBackend,
  lastSocket,
  renderApp,
  sampleGame,
  useFakeWebSocket,
  type FakeResponse,
  type SentRequest,
} from '../../test/helpers.tsx';
import type { GameView } from '../../entities/game/index.ts';

beforeEach(() => {
  useFakeWebSocket();
});

/** alice's Play search: waiting, public, 5 minutes left. */
const SEARCH: GameView = sampleGame({
  gameId: 'Srch2345',
  status: 'waiting',
  black: null,
  visibility: 'public',
  matchmaking: true,
  searchMsLeft: 300_000,
  startedAt: null,
});

/** alice is signed in; `extra` answers the requests a test is about. */
function backend(extra: (request: SentRequest) => FakeResponse | undefined = () => undefined) {
  return fakeBackend((request) => {
    const answer = extra(request);
    if (answer) return answer;
    if (request.path === '/me') return { status: 200, body: { user: ALICE_USER } };
    if (request.path === '/me/game') return { status: 200, body: null };
    return undefined;
  });
}

const playAnswer =
  (game: GameView) =>
  (request: SentRequest): FakeResponse | undefined =>
    request.method === 'POST' && request.path === '/games/play'
      ? { status: 201, body: { ...game, role: 'player', yourColor: 'white' } }
      : undefined;

/** The server accepts the page's connection and sends the search's state. */
function acceptSearch(game: GameView = SEARCH) {
  const socket = lastSocket();
  act(() => socket.open());
  act(() => socket.receive({ type: 'authenticated', player: ALICE }));
  act(() => socket.receive({ type: 'game_state', game, yourColor: 'white' }));
  return socket;
}

/** Lobby → Play → the searching screen. */
async function startSearch(requests = backend(playAnswer(SEARCH))) {
  const user = userEvent.setup();
  renderApp('/lobby');
  await user.click(await screen.findByRole('button', { name: 'Play' }));
  await waitFor(() => expect(lastSocket().url).toContain('Srch2345'));
  return { user, requests };
}

describe('the lobby’s Play card', () => {
  it('says Play games can be watched and replayed, before pressing it', async () => {
    backend();
    renderApp('/lobby');

    expect(await screen.findByRole('button', { name: 'Play' })).toBeInTheDocument();
    expect(
      screen.getByText('Play games can be watched live and replayed by anyone.'),
    ).toBeInTheDocument();
  });

  it('matched at once → the game page with the board, no searching screen, no cancel', async () => {
    const matched = sampleGame({ gameId: 'Srch2345', matchmaking: true, visibility: 'public' });
    const requests = backend(playAnswer(matched));
    await startSearch(requests);

    acceptSearch(matched);

    expect(await screen.findByRole('heading', { name: /Game Srch2345/ })).toBeInTheDocument();
    expect(screen.queryByText('Searching for an opponent…')).toBeNull();
    expect(screen.queryByRole('button', { name: /Cancel/ })).toBeNull();
    expect(requests.filter((r) => r.path === '/games/play')).toHaveLength(1);
  });

  it('you already have a game → the popup that leads to it', async () => {
    backend((request) =>
      request.path === '/games/play'
        ? {
            status: 409,
            body: errorBody('GAME_IN_PROGRESS', 'You already have a game', {
              gameId: 'Mine2345',
              status: 'active',
            }),
          }
        : undefined,
    );
    const user = userEvent.setup();
    renderApp('/lobby');

    await user.click(await screen.findByRole('button', { name: 'Play' }));

    expect(await screen.findByText('You have a game in progress')).toBeInTheDocument();
  });

  it('pressed too often (429) → wait a minute', async () => {
    backend((request) =>
      request.path === '/games/play'
        ? { status: 429, body: errorBody('RATE_LIMITED', 'Too many requests') }
        : undefined,
    );
    const user = userEvent.setup();
    renderApp('/lobby');

    await user.click(await screen.findByRole('button', { name: 'Play' }));

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'You pressed Play too often. Wait a minute and try again.',
    );
  });
});

describe('searching', () => {
  it('no board; the countdown from the server; "Cancel search" only once connected', async () => {
    await startSearch();
    // Before the server accepts the connection: the loader, nothing to press (#141).
    expect(screen.queryByRole('button', { name: 'Cancel search' })).toBeNull();

    acceptSearch();

    expect(await screen.findByText('Searching for an opponent…')).toBeInTheDocument();
    expect(screen.getByText('5:00')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Cancel search' })).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: /Game Srch2345/ })).toBeNull(); // no board page
    expect(screen.queryByRole('button', { name: /Copy link/i })).toBeNull();
  });

  it('the connection drops → "Cancel search" is hidden while it is not connected', async () => {
    await startSearch();
    const socket = acceptSearch();
    await screen.findByRole('button', { name: 'Cancel search' });

    act(() => socket.drop(1006));

    await waitFor(() => expect(screen.queryByRole('button', { name: 'Cancel search' })).toBeNull());
  });

  it('matched → the board appears (the next state is the game)', async () => {
    await startSearch();
    const socket = acceptSearch();
    await screen.findByText('Searching for an opponent…');

    act(() =>
      socket.receive({
        type: 'game_state',
        game: { ...SEARCH, status: 'active', black: BOB, searchMsLeft: null },
        yourColor: 'white',
      }),
    );

    expect(await screen.findByRole('heading', { name: /Game Srch2345/ })).toBeInTheDocument();
    expect(screen.queryByText('Searching for an opponent…')).toBeNull();
    expect(screen.queryByRole('button', { name: /Cancel/ })).toBeNull();
  });

  it('Cancel search → DELETE, then the lobby says "Search cancelled."', async () => {
    const requests = backend((request) => {
      if (request.method === 'DELETE' && request.path === '/games/Srch2345') {
        return { status: 204 };
      }
      return playAnswer(SEARCH)(request);
    });
    const { user } = await startSearch(requests);
    const socket = acceptSearch();

    await user.click(await screen.findByRole('button', { name: 'Cancel search' }));
    act(() => socket.drop(4000, 'Game ended')); // the server closes it as it cancels

    expect(await screen.findByRole('heading', { name: 'Lobby' })).toBeInTheDocument();
    expect(screen.getByText('Search cancelled.')).toBeInTheDocument();
    expect(requests.some((r) => r.method === 'DELETE' && r.path === '/games/Srch2345')).toBe(true);
    // The leave guard didn't ask: the cancel was the choice.
    expect(screen.queryByText('Stop searching?')).toBeNull();
  });

  it('nobody in time (4001) → "No opponent found in 5 minutes", Try again searches again', async () => {
    let plays = 0;
    const requests = backend((request) => {
      if (request.method === 'POST' && request.path === '/games/play') {
        plays++;
        const game = plays === 1 ? SEARCH : { ...SEARCH, gameId: 'Next2345' };
        return { status: 201, body: { ...game, role: 'player', yourColor: 'white' } };
      }
      return undefined;
    });
    const { user } = await startSearch(requests);
    const socket = acceptSearch();

    act(() => socket.drop(4001, 'No opponent found'));

    expect(
      await screen.findByText('No opponent found in 5 minutes. Try again.'),
    ).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Back to the lobby' })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Try again' }));
    await waitFor(() => expect(lastSocket().url).toContain('Next2345'));
    expect(plays).toBe(2);
  });

  it('the search is gone when the page reconnects (4404) → it says so, not "Game not found"', async () => {
    await startSearch();
    const socket = acceptSearch();

    act(() => socket.drop(4404, 'Game not found'));

    expect(
      await screen.findByText('The search ended: the connection was lost. Try again.'),
    ).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Try again' })).toBeInTheDocument();
  });

  it('leaving the page asks first: "Stop searching?"', async () => {
    const { user } = await startSearch();
    acceptSearch();
    await screen.findByText('Searching for an opponent…');

    await user.click(screen.getByRole('link', { name: /Past games/i }));

    expect(await screen.findByText('Stop searching?')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Keep searching' })).toBeInTheDocument();
  });
});

describe('a private game waiting for its friend', () => {
  const WAITING: GameView = sampleGame({ status: 'waiting', black: null, startedAt: null });

  function openWaiting(requests: SentRequest[]) {
    renderApp('/game/AbCd2345');
    return requests;
  }

  it('"Cancel game" once connected → DELETE, then the lobby says "Game cancelled."', async () => {
    const requests = openWaiting(
      backend((request) => {
        if (request.method === 'GET' && request.path === '/games/AbCd2345') {
          return { status: 200, body: { ...WAITING, role: 'player', yourColor: 'white' } };
        }
        if (request.method === 'DELETE' && request.path === '/games/AbCd2345') {
          return { status: 204 };
        }
        return undefined;
      }),
    );
    const user = userEvent.setup();
    await waitFor(() => expect(lastSocket().url).toContain('AbCd2345'));
    expect(screen.queryByRole('button', { name: 'Cancel game' })).toBeNull();
    acceptSearch(WAITING);

    await user.click(await screen.findByRole('button', { name: 'Cancel game' }));

    expect(await screen.findByRole('heading', { name: 'Lobby' })).toBeInTheDocument();
    expect(screen.getByText('Game cancelled.')).toBeInTheDocument();
    expect(requests.some((r) => r.method === 'DELETE')).toBe(true);
  });

  it('"Cancel game" is hidden while the connection is down', async () => {
    openWaiting(
      backend((request) =>
        request.method === 'GET' && request.path === '/games/AbCd2345'
          ? { status: 200, body: { ...WAITING, role: 'player', yourColor: 'white' } }
          : undefined,
      ),
    );
    await waitFor(() => expect(lastSocket().url).toContain('AbCd2345'));
    const socket = acceptSearch(WAITING);
    await screen.findByRole('button', { name: 'Cancel game' });

    act(() => socket.drop(1006));

    await waitFor(() => expect(screen.queryByRole('button', { name: 'Cancel game' })).toBeNull());
    expect(screen.getByRole('heading', { name: /Game AbCd2345/ })).toBeInTheDocument();
  });

  it('the friend joined meanwhile (GAME_NOT_WAITING) → stays, the game goes on', async () => {
    openWaiting(
      backend((request) => {
        if (request.method === 'GET' && request.path === '/games/AbCd2345') {
          return { status: 200, body: { ...WAITING, role: 'player', yourColor: 'white' } };
        }
        if (request.method === 'DELETE') {
          return { status: 409, body: errorBody('GAME_NOT_WAITING', 'Someone joined') };
        }
        return undefined;
      }),
    );
    const user = userEvent.setup();
    await waitFor(() => expect(lastSocket().url).toContain('AbCd2345'));
    const socket = acceptSearch(WAITING);

    await user.click(await screen.findByRole('button', { name: 'Cancel game' }));
    act(() =>
      socket.receive({
        type: 'game_state',
        game: { ...WAITING, status: 'active', black: BOB },
        yourColor: 'white',
      }),
    );

    await waitFor(() => expect(screen.queryByRole('button', { name: /Cancel/ })).toBeNull());
    expect(screen.getByRole('heading', { name: /Game AbCd2345/ })).toBeInTheDocument();
    expect(screen.queryByRole('alert')).toBeNull();
  });
});

describe('more Play situations', () => {
  it('a double click sends one Play', async () => {
    const requests = backend(playAnswer(SEARCH));
    const user = userEvent.setup();
    renderApp('/lobby');

    await user.dblClick(await screen.findByRole('button', { name: 'Play' }));

    await waitFor(() => expect(lastSocket().url).toContain('Srch2345'));
    expect(requests.filter((r) => r.path === '/games/play')).toHaveLength(1);
  });

  it('the server is full (503) → its message, still in the lobby', async () => {
    backend((request) =>
      request.path === '/games/play'
        ? {
            status: 503,
            body: errorBody(
              'TOO_MANY_LIVE_GAMES',
              'Too many live games are being played. Wait for some time to start a new game.',
            ),
          }
        : undefined,
    );
    const user = userEvent.setup();
    renderApp('/lobby');

    await user.click(await screen.findByRole('button', { name: 'Play' }));

    expect(await screen.findByRole('alert')).toHaveTextContent(/Too many live games/);
    expect(screen.getByRole('heading', { name: 'Lobby' })).toBeInTheDocument();
  });

  it('the lobby’s current game says "Searching for an opponent" for a search', async () => {
    backend((request) =>
      request.path === '/me/game'
        ? {
            status: 200,
            body: {
              gameId: 'Srch2345',
              status: 'waiting',
              yourColor: 'white',
              opponent: null,
              movesPlayed: 0,
              bot: null,
              takebacks: 0,
              matchmaking: true,
              createdAt: '2026-12-28T10:00:00.000Z',
            },
          }
        : undefined,
    );
    renderApp('/lobby');

    expect(await screen.findByText('Searching for an opponent')).toBeInTheDocument();
  });

  it('the search is closed from elsewhere (4000) → "The search ended.", Try again', async () => {
    await startSearch();
    const socket = acceptSearch();

    act(() => socket.drop(4000, 'Game ended'));

    expect(await screen.findByText('The search ended.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Try again' })).toBeInTheDocument();
  });

  it('the countdown goes down from the server’s time left', async () => {
    await startSearch();
    acceptSearch({ ...SEARCH, searchMsLeft: 65_000 });

    expect(await screen.findByText('1:05')).toBeInTheDocument();
    expect(await screen.findByText('1:04', {}, { timeout: 3_000 })).toBeInTheDocument();
  });
});
