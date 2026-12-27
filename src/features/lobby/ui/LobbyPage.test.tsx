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

/** alice is logged in; `extra` answers the requests a test is about. */
function backend(extra: (request: SentRequest) => FakeResponse | undefined = () => undefined) {
  return fakeBackend((request) => {
    const answer = extra(request);
    if (answer) return answer;
    if (request.path === '/me') return { status: 200, body: { user: ALICE_USER } };
    if (request.path === '/me/game') return { status: 200, body: null };
    if (request.path.endsWith('/join')) {
      return { status: 200, body: { ...sampleGame(), yourColor: 'white' } };
    }
    return undefined;
  });
}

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

  it('who can watch (backend #201): Private unless chosen; Public is sent as asked', async () => {
    const requests = backend((request) =>
      request.method === 'POST' && request.path === '/games'
        ? { status: 201, body: { ...sampleGame({ status: 'waiting' }), yourColor: 'white' } }
        : undefined,
    );
    const user = userEvent.setup();
    renderApp('/lobby');

    const privately = await screen.findByRole('button', { name: 'Private' });
    expect(privately).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByText(/Only the two players can see this game/)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Public' }));
    expect(screen.getByText(/Anyone signed in with the link can watch live/)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Create game' }));

    await screen.findByRole('heading', { name: /Game AbCd2345/ });
    expect(requests.find((r) => r.path === '/games')?.body).toEqual({
      color: 'random',
      visibility: 'public',
    });
  });

  it('a game created without choosing is private', async () => {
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
      visibility: 'private',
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

describe('join a game', () => {
  it('a pasted link → that game', async () => {
    const requests = backend();
    const user = userEvent.setup();
    renderApp('/lobby');

    await user.type(
      await screen.findByLabelText('Game ID or link'),
      'http://localhost:5173/game/AbCd2345',
    );
    await user.click(screen.getByRole('button', { name: 'Join game' }));

    expect(await screen.findByRole('heading', { name: /Game AbCd2345/ })).toBeInTheDocument();
    expect(requests.some((r) => r.path === '/games/AbCd2345/join')).toBe(true);
  });

  it("the game is joined once: the game page uses the lobby's answer (#49)", async () => {
    const requests = backend();
    const user = userEvent.setup();
    renderApp('/lobby');

    await user.type(await screen.findByLabelText('Game ID or link'), 'AbCd2345');
    await user.click(screen.getByRole('button', { name: 'Join game' }));

    expect(await screen.findByRole('heading', { name: /Game AbCd2345/ })).toBeInTheDocument();
    expect(requests.filter((r) => r.path === '/games/AbCd2345/join')).toHaveLength(1);
  });

  it('a join refused (game full) → shown in the lobby, the game page not opened', async () => {
    backend((request) =>
      request.path.endsWith('/join')
        ? { status: 409, body: errorBody('GAME_FULL', 'This game already has two players.') }
        : undefined,
    );
    const user = userEvent.setup();
    renderApp('/lobby');

    await user.type(await screen.findByLabelText('Game ID or link'), 'AbCd2345');
    await user.click(screen.getByRole('button', { name: 'Join game' }));

    expect(await screen.findByRole('alert')).toHaveTextContent(/two players|full/i);
    expect(screen.getByRole('heading', { name: 'Lobby' })).toBeInTheDocument();
  });

  it('not an ID → explained, nothing sent', async () => {
    const requests = backend();
    const user = userEvent.setup();
    renderApp('/lobby');

    await user.type(await screen.findByLabelText('Game ID or link'), 'hello');
    await user.click(screen.getByRole('button', { name: 'Join game' }));

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Enter an 8-character game ID, or paste the game link.',
    );
    expect(requests.some((r) => r.path.endsWith('/join'))).toBe(false);
  });

  it.each([
    ['GAME_FULL', 409, 'This game already has two players.'],
    ['GAME_NOT_FOUND', 404, 'No live game with this ID.'],
  ])('%s → explained in the lobby', async (code, status, text) => {
    backend((request) =>
      request.path.endsWith('/join') ? { status, body: errorBody(code, 'x') } : undefined,
    );
    const user = userEvent.setup();
    renderApp('/lobby');

    await user.type(await screen.findByLabelText('Game ID or link'), 'AbCd2345');
    await user.click(screen.getByRole('button', { name: 'Join game' }));

    expect(await screen.findByRole('alert')).toHaveTextContent(text);
    expect(screen.getByRole('heading', { name: 'Lobby' })).toBeInTheDocument();
  });
});

describe('your current games', () => {
  const summary = (overrides: Partial<GameSummary>): GameSummary => ({
    gameId: 'AbCd2345',
    bot: null,
    takebacks: 0,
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
