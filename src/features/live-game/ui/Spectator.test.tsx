/**
 * Public games, part 1 (Quick-Chess/QuickChess_Backend#201): opening a game link by role (the
 * read first), joining or watching, the spectator view, and a spectator who takes the seat on
 * the same connection. The test plays the server through fakeBackend and a fake WebSocket.
 */
import { act, screen, waitFor } from '@testing-library/react';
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
import type { GameView, PlayedMove, ServerMessage } from '../../../entities/game/index.ts';

beforeEach(() => {
  useFakeWebSocket();
});
afterEach(() => {
  vi.useRealTimers();
});

const CAROL = { name: 'carol' };
const E4: PlayedMove = { color: 'white', from: 'e2', to: 'e4', san: 'e4', clockMsLeft: 600_000 };

/** A public game being played by alice (White) and bob (Black). */
const publicGame = (overrides: Partial<GameView> = {}) =>
  sampleGame({ visibility: 'public', white: ALICE, black: BOB, ...overrides });

/** carol is signed in; `game` answers GET /games/:id; `extra` answers anything first. */
function backend(
  game: (request: SentRequest) => FakeResponse | undefined,
  extra: (request: SentRequest) => FakeResponse | undefined = () => undefined,
) {
  return fakeBackend((request) => {
    const answer = extra(request);
    if (answer) return answer;
    if (request.path === '/me')
      return { status: 200, body: { user: { ...ALICE_USER, username: 'carol' } } };
    if (request.path === '/me/game') return { status: 200, body: null };
    if (request.method === 'GET' && request.path === '/games/AbCd2345') return game(request);
    return undefined;
  });
}

const watching = (game: GameView) => () => ({
  status: 200,
  body: { ...game, role: 'spectator', yourColor: null },
});

const preview =
  (overrides: Record<string, unknown> = {}) =>
  () => ({
    status: 200,
    body: {
      role: 'visitor',
      gameId: 'AbCd2345',
      status: 'waiting',
      visibility: 'public',
      creator: ALICE,
      creatorColor: 'white',
      timeControl: { initialMs: 600_000, incrementMs: 0 },
      canJoin: true,
      canWatch: true,
      ...overrides,
    },
  });

/** The game page's socket, opened and authenticated. */
async function connected() {
  await waitFor(() => expect(FakeWebSocket.instances).not.toHaveLength(0));
  const socket = lastSocket();
  act(() => socket.open());
  act(() => socket.receive({ type: 'authenticated', player: CAROL }));
  return socket;
}

function serverSends(message: ServerMessage) {
  act(() => lastSocket().receive(message));
}

const asSpectator = (game: GameView): ServerMessage => ({
  type: 'game_state',
  game,
  role: 'spectator',
  yourColor: null,
});

describe('opening a link to a public game being played', () => {
  it('the spectator view: both players, the status by colour, "watching", no game actions', async () => {
    backend(watching(publicGame({ spectators: 2 })));
    renderApp('/game/AbCd2345');

    expect(await screen.findByText(/You’re watching this game/)).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: /Game AbCd2345/ })).toBeInTheDocument();
    expect(screen.getByText('alice')).toBeInTheDocument();
    expect(screen.getByText('bob')).toBeInTheDocument();
    expect(screen.getByText('White to move.')).toBeInTheDocument();
    expect(screen.getByText('Public')).toBeInTheDocument();
    expect(screen.getByText('2 watching')).toBeInTheDocument();
    for (const name of [/Resign/, /Offer draw/, /Take back/, /Hint/, /Join as player/]) {
      expect(screen.queryByRole('button', { name })).not.toBeInTheDocument();
    }
    expect(screen.queryByRole('link', { name: /Analy/ })).not.toBeInTheDocument();
  });

  it('nothing is ever sent, and moves and counts arrive live', async () => {
    backend(watching(publicGame()));
    renderApp('/game/AbCd2345');
    const socket = await connected();

    serverSends(asSpectator(publicGame({ moves: [E4], turn: 'black', fen: 'x' })));
    serverSends({ type: 'spectators', count: 4 });

    expect(await screen.findByText('Black to move.')).toBeInTheDocument();
    expect(screen.getByText('4 watching')).toBeInTheDocument();
    expect(socket.sent).toEqual([]);
  });

  it('Flip board puts Black at the bottom', async () => {
    const user = userEvent.setup();
    backend(watching(publicGame()));
    renderApp('/game/AbCd2345');
    await screen.findByText(/You’re watching this game/);
    const order = () =>
      ['alice', 'bob'].sort((a, b) =>
        screen.getByText(a).compareDocumentPosition(screen.getByText(b)) &
        Node.DOCUMENT_POSITION_FOLLOWING
          ? -1
          : 1,
      );
    expect(order()).toEqual(['bob', 'alice']); // Black on top, White at the bottom

    await user.click(screen.getByRole('button', { name: 'Flip board' }));

    expect(order()).toEqual(['alice', 'bob']);
  });

  it('a player away and a draw offer are shown by colour', async () => {
    backend(watching(publicGame({ moves: [E4], firstMoveMsLeft: null })));
    renderApp('/game/AbCd2345');
    await connected();

    serverSends(
      asSpectator(
        publicGame({
          moves: [E4],
          firstMoveMsLeft: null,
          drawOffer: 'white',
          disconnectMsLeft: { white: null, black: 42_000 },
        }),
      ),
    );

    expect(
      await screen.findByText(/Black disconnected\. Waiting for them to reconnect… \(42 s\)/),
    ).toBeInTheDocument();
    expect(screen.getByText('White offered a draw.')).toBeInTheDocument();
  });

  it("'presence' (backend #220) marks each player connected or not, as it arrives", async () => {
    backend(watching(publicGame({ moves: [E4], firstMoveMsLeft: null })));
    renderApp('/game/AbCd2345');
    await connected();
    serverSends(asSpectator(publicGame({ moves: [E4], firstMoveMsLeft: null })));
    await screen.findAllByTitle('Connected');

    serverSends({ type: 'presence', white: true, black: false });

    expect(await screen.findByTitle('Disconnected')).toBeInTheDocument();
    expect(screen.getAllByTitle('Connected')).toHaveLength(1);
  });

  it('opened on another device or tab (4410): "Watch here" connects again', async () => {
    backend(watching(publicGame()));
    renderApp('/game/AbCd2345');
    await connected();
    serverSends(asSpectator(publicGame()));
    const sockets = FakeWebSocket.instances.length;

    act(() => lastSocket().drop(4410, 'Game opened on another device'));
    await userEvent.click(await screen.findByRole('button', { name: 'Watch here' }));

    await waitFor(() => expect(FakeWebSocket.instances).toHaveLength(sockets + 1));
  });

  it('the end: the result by colour, then the connection closes; Back to lobby', async () => {
    backend(watching(publicGame()));
    renderApp('/game/AbCd2345');
    const socket = await connected();

    serverSends(
      asSpectator(
        publicGame({ status: 'finished', result: { winner: 'black', reason: 'resignation' } }),
      ),
    );
    act(() => socket.drop(4000, 'Game ended'));

    expect(await screen.findByText('Black won. White resigned.')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Back to lobby' })).toHaveAttribute('href', '/lobby');
    expect(FakeWebSocket.instances).toHaveLength(1);
  });

  it('a hidden page keeps the connection: a spectator has no away rule', async () => {
    backend(watching(publicGame({ moves: [E4], firstMoveMsLeft: null })));
    renderApp('/game/AbCd2345');
    const socket = await connected();

    Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'hidden' });
    act(() => {
      document.dispatchEvent(new Event('visibilitychange'));
    });

    expect(socket.readyState).toBe(FakeWebSocket.OPEN);
    Object.defineProperty(document, 'visibilityState', {
      configurable: true,
      get: () => 'visible',
    });
  });
});

describe('refused', () => {
  it('403 GAME_PRIVATE → "This game is private." and the way to the lobby; no connection', async () => {
    backend(() => ({ status: 403, body: errorBody('GAME_PRIVATE', 'This game is private') }));
    renderApp('/game/AbCd2345');

    expect(await screen.findByText('This game is private.')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Go to the lobby' })).toHaveAttribute('href', '/lobby');
    expect(FakeWebSocket.instances).toHaveLength(0);
  });

  it.each([
    [4403, 'This game is private.'],
    [4430, 'This game has as many spectators as it can take. Try again later.'],
  ])('the connection closed with %i → its message, and no reconnect', async (code, message) => {
    backend(watching(publicGame()));
    renderApp('/game/AbCd2345');
    const socket = await connected();
    vi.useFakeTimers();

    act(() => socket.drop(code, 'refused'));
    act(() => vi.advanceTimersByTime(30_000));

    expect(screen.getByText(message)).toBeInTheDocument();
    expect(FakeWebSocket.instances).toHaveLength(1);
  });
});

describe('a waiting public game: Join as player or Watch', () => {
  it('the choice card: who waits, the colour you would play, the time, Public', async () => {
    backend(preview());
    renderApp('/game/AbCd2345');

    expect(await screen.findByRole('heading', { name: 'Join or watch' })).toBeInTheDocument();
    expect(screen.getByText('alice')).toBeInTheDocument();
    expect(screen.getByText('Black')).toBeInTheDocument();
    expect(screen.getByText('10 min')).toBeInTheDocument();
    expect(screen.getByText('Public')).toBeInTheDocument();
    expect(FakeWebSocket.instances).toHaveLength(0); // nothing opened before you choose
  });

  it('Watch → connects and waits for the state; then the spectator view of the waiting game', async () => {
    const user = userEvent.setup();
    backend(preview());
    renderApp('/game/AbCd2345');

    await user.click(await screen.findByRole('button', { name: 'Watch' }));
    expect(screen.getByText('Connecting to the game…')).toBeInTheDocument();
    await connected();
    serverSends(asSpectator(publicGame({ status: 'waiting', black: null, firstMoveMsLeft: null })));

    expect(await screen.findByText('Waiting for an opponent.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Join as player' })).toBeInTheDocument();
  });

  it('Join as player → POST join → the player view', async () => {
    const user = userEvent.setup();
    const requests = backend(preview(), (request) =>
      request.path === '/games/AbCd2345/join'
        ? { status: 200, body: { ...publicGame(), role: 'player', yourColor: 'black' } }
        : undefined,
    );
    renderApp('/game/AbCd2345');

    await user.click(await screen.findByRole('button', { name: 'Join as player' }));

    expect(await screen.findByRole('button', { name: /Resign/ })).toBeInTheDocument();
    expect(requests.filter((r) => r.path === '/games/AbCd2345/join')).toHaveLength(1);
  });

  it('someone else was faster (409 GAME_FULL) → read again: watching it, with the notice', async () => {
    const user = userEvent.setup();
    let reads = 0;
    backend(
      () => {
        reads++;
        return reads === 1 ? preview()() : watching(publicGame())();
      },
      (request) =>
        request.path === '/games/AbCd2345/join'
          ? { status: 409, body: errorBody('GAME_FULL', 'This game already has two players') }
          : undefined,
    );
    renderApp('/game/AbCd2345');

    await user.click(await screen.findByRole('button', { name: 'Join as player' }));

    expect(
      await screen.findByText('Someone just took the seat. You can still watch.'),
    ).toBeInTheDocument();
    expect(screen.getByText(/You’re watching this game/)).toBeInTheDocument();
  });

  it('a waiting private game (no Watch) is joined at once, as a shared link always was', async () => {
    const requests = backend(preview({ visibility: 'private', canWatch: false }), (request) =>
      request.path === '/games/AbCd2345/join'
        ? { status: 200, body: { ...sampleGame(), role: 'player', yourColor: 'black' } }
        : undefined,
    );
    renderApp('/game/AbCd2345');

    expect(await screen.findByRole('button', { name: /Resign/ })).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Join or watch' })).not.toBeInTheDocument();
    expect(requests.filter((r) => r.path === '/games/AbCd2345/join')).toHaveLength(1);
  });
});

describe('a spectator takes the empty seat (one connection, backend #201)', () => {
  const waiting = () => publicGame({ status: 'waiting', black: null, firstMoveMsLeft: null });

  it('Join as player → the same connection becomes a player’s: the player view, no reconnect', async () => {
    const user = userEvent.setup();
    const requests = backend(watching(waiting()), (request) =>
      request.path === '/games/AbCd2345/join'
        ? {
            status: 200,
            body: { ...publicGame({ black: CAROL }), role: 'player', yourColor: 'black' },
          }
        : undefined,
    );
    renderApp('/game/AbCd2345');
    const socket = await connected();

    await user.click(await screen.findByRole('button', { name: 'Join as player' }));
    expect(screen.getByRole('button', { name: /Joining/ })).toBeInTheDocument();
    // The server switches this connection and sends the player's state on it.
    serverSends({
      type: 'game_state',
      game: publicGame({ black: CAROL }),
      role: 'player',
      yourColor: 'black',
    });

    expect(await screen.findByRole('button', { name: /Resign/ })).toBeInTheDocument();
    expect(screen.queryByText(/You’re watching this game/)).not.toBeInTheDocument();
    expect(FakeWebSocket.instances).toHaveLength(1);
    expect(socket.readyState).toBe(FakeWebSocket.OPEN);
    expect(requests.filter((r) => r.path === '/games/AbCd2345/join')).toHaveLength(1);
  });

  it('409 GAME_FULL → "Someone just took the seat", and still watching', async () => {
    const user = userEvent.setup();
    backend(watching(waiting()), (request) =>
      request.path === '/games/AbCd2345/join'
        ? { status: 409, body: errorBody('GAME_FULL', 'This game already has two players') }
        : undefined,
    );
    renderApp('/game/AbCd2345');
    await connected();

    await user.click(await screen.findByRole('button', { name: 'Join as player' }));

    expect(
      await screen.findByText('Someone just took the seat. You’re still watching.'),
    ).toBeInTheDocument();
    expect(screen.getByText(/You’re watching this game/)).toBeInTheDocument();
  });

  it('the creator cancels while you watch → "closed before anyone joined"', async () => {
    backend(watching(waiting()));
    renderApp('/game/AbCd2345');
    const socket = await connected();

    act(() => socket.drop(4000, 'Game ended'));

    expect(
      await screen.findByText('This game was closed before anyone joined.'),
    ).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Join as player' })).not.toBeInTheDocument();
  });
});

describe('players see the count and the visibility', () => {
  it('"N watching" appears when people watch, live; Public badge; the share hint while waiting', async () => {
    backend(() => ({
      status: 200,
      body: {
        ...publicGame({ status: 'waiting', black: null, firstMoveMsLeft: null }),
        role: 'player',
        yourColor: 'white',
      },
    }));
    renderApp('/game/AbCd2345');
    await connected();

    expect(await screen.findByText('Public')).toBeInTheDocument();
    expect(
      screen.getByText('Invite a player, or share the link to let people watch.'),
    ).toBeInTheDocument();
    expect(screen.queryByText(/watching$/)).not.toBeInTheDocument();

    serverSends({ type: 'spectators', count: 3 });
    expect(await screen.findByText('3 watching')).toBeInTheDocument();
  });

  it('a private game says Private, and no share hint', async () => {
    backend(() => ({ status: 200, body: { ...sampleGame(), role: 'player', yourColor: 'white' } }));
    renderApp('/game/AbCd2345');
    await connected();

    expect(await screen.findByText('Private')).toBeInTheDocument();
    expect(screen.queryByText(/share the link to let people watch/)).not.toBeInTheDocument();
  });
});
