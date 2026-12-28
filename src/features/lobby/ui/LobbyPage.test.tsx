/**
 * F2: the lobby — create a game, join one by ID or link, your recent games.
 */
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it } from 'vitest';
import {
  ALICE_USER,
  BOB,
  errorBody,
  fakeBackend,
  renderApp,
  sampleGame,
  useFakeWebSocket,
  type FakeResponse,
  type SentRequest,
} from '../../../test/helpers.tsx';
import { type GameSummary } from '../../../entities/game/index.ts';

beforeEach(() => {
  useFakeWebSocket();
});

/** GET /games/:id of bob's waiting private game, for alice (backend #201). */
const WAITING_PREVIEW = {
  role: 'visitor',
  gameId: 'AbCd2345',
  status: 'waiting',
  visibility: 'private',
  creator: { name: 'bob' },
  creatorColor: 'white',
  timeControl: { initialMs: 600_000, incrementMs: 0 },
  canJoin: true,
  canWatch: false,
};

/** alice is logged in; `extra` answers the requests a test is about. */
function backend(extra: (request: SentRequest) => FakeResponse | undefined = () => undefined) {
  return fakeBackend((request) => {
    const answer = extra(request);
    if (answer) return answer;
    if (request.path === '/me') return { status: 200, body: { user: ALICE_USER } };
    if (request.path === '/me/game') return { status: 200, body: null };
    if (request.method === 'GET' && request.path === '/games/AbCd2345') {
      return { status: 200, body: WAITING_PREVIEW };
    }
    return undefined;
  });
}

describe('the options (#204)', () => {
  it('Play, Private game, Spectate, Play vs computer, then Have a code?', async () => {
    backend((request) =>
      request.path === '/bots'
        ? {
            status: 200,
            body: {
              enabled: true,
              engine: { name: 'Stockfish 17' },
              levels: [{ level: 1, name: 'Beginner', approxElo: 800, description: 'Learning.' }],
              characters: [],
              custom: null,
              timeControls: [{ initialMs: 600_000, incrementMs: 0 }],
              hintsPerGame: 3,
            },
          }
        : undefined,
    );
    renderApp('/lobby');

    await screen.findByText(/No opponent online\? Play Stockfish 17/);
    expect(screen.getAllByRole('heading', { level: 2 }).map((h) => h.textContent)).toEqual([
      'Play',
      'Private game',
      'Spectate',
      'Play vs computer',
      'Have a code?',
    ]);
  });
});

describe('create a game', () => {
  it('with the chosen color → the new game page', async () => {
    const requests = backend((request) =>
      request.method === 'POST' && request.path === '/games'
        ? { status: 201, body: { ...sampleGame({ status: 'waiting' }), yourColor: 'black' } }
        : undefined,
    );
    const user = userEvent.setup();
    renderApp('/lobby');

    await user.click(await screen.findByRole('button', { name: /Black$/ }));
    expect(screen.getByRole('button', { name: /Black$/ })).toHaveAttribute('aria-pressed', 'true');
    await user.click(screen.getByRole('button', { name: 'Create game' }));

    expect(await screen.findByRole('heading', { name: /Game AbCd2345/ })).toBeInTheDocument();
    expect(requests.find((r) => r.path === '/games')).toMatchObject({
      body: { color: 'black' },
      withCookies: true,
    });
  });

  it('Spectators (#204): On at first, with what it means; Off sends private', async () => {
    const requests = backend((request) =>
      request.method === 'POST' && request.path === '/games'
        ? { status: 201, body: { ...sampleGame({ status: 'waiting' }), yourColor: 'white' } }
        : undefined,
    );
    const user = userEvent.setup();
    renderApp('/lobby');

    const spectators = await screen.findByRole('switch', { name: 'Spectators' });
    expect(spectators).toHaveAttribute('aria-checked', 'true');
    expect(spectators).toHaveTextContent('Spectators On');
    expect(
      screen.getByText(/Anyone signed in can watch it live, and replay it/),
    ).toBeInTheDocument();
    await user.click(spectators);
    expect(spectators).toHaveAttribute('aria-checked', 'false');
    expect(spectators).toHaveTextContent('Spectators Off');
    expect(screen.getByText(/Only the players can see this game/)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Create game' }));

    await screen.findByRole('heading', { name: /Game AbCd2345/ });
    expect(requests.find((r) => r.path === '/games')?.body).toEqual({
      color: 'random',
      visibility: 'private',
    });
  });

  it('a game created without choosing has Spectators On (public, #204)', async () => {
    const requests = backend((request) =>
      request.method === 'POST' && request.path === '/games'
        ? { status: 201, body: { ...sampleGame({ status: 'waiting' }), yourColor: 'white' } }
        : undefined,
    );
    const user = userEvent.setup();
    renderApp('/lobby');

    await user.click(await screen.findByRole('button', { name: 'Create game' }));

    await screen.findByRole('heading', { name: /Game AbCd2345/ });
    expect(requests.find((r) => r.path === '/games')?.body).toEqual({
      color: 'random',
      visibility: 'public',
    });
  });

  it('the session was rejected → back to the login screen', async () => {
    backend((request) =>
      request.path === '/games'
        ? { status: 401, body: errorBody('INVALID_TOKEN', 'Unknown or expired token') }
        : undefined,
    );
    const user = userEvent.setup();
    renderApp('/lobby');

    await user.click(await screen.findByRole('button', { name: 'Create game' }));

    expect(await screen.findByRole('heading', { name: 'Log in' })).toBeInTheDocument();
  });
});

describe('join a game (backend #222: the game page asks, then joins on its connection)', () => {
  it("a pasted link → that game's page, which asks first; the lobby sends nothing", async () => {
    const requests = backend();
    const user = userEvent.setup();
    const { router } = renderApp('/lobby');

    await user.type(
      await screen.findByLabelText('Game ID or link'),
      'http://localhost:5173/game/AbCd2345',
    );
    await user.click(screen.getByRole('button', { name: 'Join game' }));

    expect(await screen.findByRole('heading', { name: 'Join this game?' })).toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/game/AbCd2345');
    expect(requests.filter((r) => r.method !== 'GET')).toEqual([]);
  });

  it("an ID → that game's page", async () => {
    backend();
    const user = userEvent.setup();
    const { router } = renderApp('/lobby');

    await user.type(await screen.findByLabelText('Game ID or link'), 'AbCd2345');
    await user.click(screen.getByRole('button', { name: 'Join game' }));

    expect(await screen.findByRole('button', { name: 'Join as player' })).toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/game/AbCd2345');
  });

  it('not an ID → explained, nothing sent, still in the lobby', async () => {
    const requests = backend();
    const user = userEvent.setup();
    renderApp('/lobby');

    await user.type(await screen.findByLabelText('Game ID or link'), 'hello');
    await user.click(screen.getByRole('button', { name: 'Join game' }));

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Enter an 8-character game ID, or paste the game link.',
    );
    expect(requests.some((r) => r.path.startsWith('/games/'))).toBe(false);
    expect(screen.getByRole('heading', { name: 'Lobby' })).toBeInTheDocument();
  });
});

describe('your current games', () => {
  const summary = (overrides: Partial<GameSummary>): GameSummary => ({
    gameId: 'AbCd2345',
    bot: null,
    takebacks: 0,
    matchmaking: false,
    status: 'active',
    yourColor: 'white',
    opponent: BOB,
    movesPlayed: 0,
    createdAt: '2026-12-01T09:50:00.000Z',
    ...overrides,
  });

  it.each([
    [
      summary({ gameId: 'Wait2345', status: 'waiting', opponent: null }),
      ['nobody yet', 'Waiting for an opponent'],
    ],
    [summary({ gameId: 'Play2345', movesPlayed: 12 }), ['vs bob', 'In progress · 12 moves']],
  ])(
    'your game (one at most, backend #175): opponent and state; it opens the game',
    async (game, texts) => {
      backend((request) => (request.path === '/me/game' ? { status: 200, body: game } : undefined));
      renderApp('/lobby');

      expect(await screen.findByRole('heading', { name: 'Your current game' })).toBeInTheDocument();
      const rows = within(screen.getByRole('list')).getAllByRole('link');
      expect(rows).toHaveLength(1);
      expect(rows[0]).toHaveAttribute('href', `/game/${game.gameId}`);
      for (const text of texts) expect(rows[0]).toHaveTextContent(text);
    },
  );

  it.each([
    ['active', 'Continue →'],
    ['waiting', 'Open →'],
  ] as const)(
    'your game (%s) is the first thing in the lobby, above Create game: %s',
    async (status, label) => {
      backend((request) =>
        request.path === '/me/game'
          ? { status: 200, body: summary({ gameId: 'Top23456', status }) }
          : undefined,
      );
      renderApp('/lobby');

      const card = await screen.findByRole('link', { name: new RegExp(label) });
      expect(card).toHaveAttribute('href', '/game/Top23456');
      const create = screen.getByRole('button', { name: 'Create game' });
      // The card comes before the forms in the page (DOCUMENT_POSITION_FOLLOWING = 4).
      expect(card.compareDocumentPosition(create) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
      expect(screen.getByRole('region', { name: 'Your current game' })).toContainElement(card);
    },
  );

  it('creating while you have a game in progress (409 GAME_IN_PROGRESS) → the popup: Go back to it', async () => {
    backend((request) =>
      request.method === 'POST' && request.path === '/games'
        ? {
            status: 409,
            body: errorBody('GAME_IN_PROGRESS', 'x', { gameId: 'Play2345', status: 'active' }),
          }
        : undefined,
    );
    const user = userEvent.setup();
    const { router } = renderApp('/lobby');

    await user.click(await screen.findByRole('button', { name: 'Create game' }));

    const dialog = await screen.findByRole('alertdialog', { name: 'You have a game in progress' });
    await user.click(within(dialog).getByRole('button', { name: 'Go back to it' }));
    await waitFor(() => expect(router.state.location.pathname).toBe('/game/Play2345'));
  });

  it('no Past games link or record in the lobby (both live on Past games, in the header)', async () => {
    const requests = backend();
    renderApp('/lobby');

    await screen.findByRole('heading', { name: 'Lobby' });
    const links = screen.getAllByRole('link', { name: /Past games/ });
    expect(links).toHaveLength(1);
    expect(links[0]?.closest('header')).not.toBeNull();
    expect(screen.queryByLabelText('Your record')).not.toBeInTheDocument();
    expect(requests.some((r) => r.path === '/me/stats')).toBe(false);
  });

  it('no game (or it fails to load) → nothing shown, the lobby still works', async () => {
    backend((request) =>
      request.path === '/me/game' ? { status: 500, body: errorBody('INTERNAL', 'x') } : undefined,
    );
    renderApp('/lobby');

    expect(await screen.findByRole('button', { name: 'Create game' })).toBeInTheDocument();
    expect(screen.queryByText('Your current game')).not.toBeInTheDocument();
  });
});
