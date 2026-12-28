/**
 * Public games (Quick-Chess/QuickChess_Backend#201, #222): opening a game link by role (the read
 * first), joining or watching over the connection (the server's offer, then 'join' or 'watch'),
 * the spectator view, and a spectator who takes the seat on the same connection. The test plays
 * the server through fakeBackend and a fake WebSocket.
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

const SEAT_TAKEN: ServerMessage = { type: 'seat_taken' };
const SEAT_AVAILABLE: ServerMessage = { type: 'seat_available', canWatch: true };

/**
 * Open the link to `game` and watch it: Watch on the page, then the server's offer (seat_taken for
 * a game being played, seat_available for a waiting one), answered with 'watch', then the state.
 */
async function watchFromLink(
  game: GameView,
  extra?: (request: SentRequest) => FakeResponse | undefined,
) {
  const waitingGame = game.status === 'waiting';
  const requests = backend(waitingGame ? preview() : watching(game), extra);
  renderApp('/game/AbCd2345');
  await userEvent.click(await screen.findByRole('button', { name: 'Watch' }));
  const socket = await connected();
  serverSends(waitingGame ? SEAT_AVAILABLE : SEAT_TAKEN);
  await waitFor(() => expect(socket.sent).toEqual([{ type: 'watch' }]));
  serverSends(asSpectator(game));
  await screen.findByText(/You’re watching this game/);
  return { socket, requests };
}

describe('opening a link to a public game being played', () => {
  it('the spectator view: both players, the status by colour, "watching", no game actions', async () => {
    await watchFromLink(publicGame({ spectators: 2 }));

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

  it("nothing is sent but 'watch', and moves and counts arrive live", async () => {
    const { socket } = await watchFromLink(publicGame());

    serverSends(asSpectator(publicGame({ moves: [E4], turn: 'black', fen: 'x' })));
    serverSends({ type: 'spectators', count: 4 });

    expect(await screen.findByText('Black to move.')).toBeInTheDocument();
    expect(screen.getByText('4 watching')).toBeInTheDocument();
    expect(socket.sent).toEqual([{ type: 'watch' }]);
  });

  it('Flip board puts Black at the bottom', async () => {
    const user = userEvent.setup();
    await watchFromLink(publicGame());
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
    await watchFromLink(publicGame({ moves: [E4], firstMoveMsLeft: null }));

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
    await watchFromLink(publicGame({ moves: [E4], firstMoveMsLeft: null }));
    await screen.findAllByTitle('Connected');

    serverSends({ type: 'presence', white: true, black: false });

    expect(await screen.findByTitle('Disconnected')).toBeInTheDocument();
    expect(screen.getAllByTitle('Connected')).toHaveLength(1);
  });

  it('opened on another device or tab (4410): "Watch here" connects again', async () => {
    await watchFromLink(publicGame());
    const sockets = FakeWebSocket.instances.length;

    act(() => lastSocket().drop(4410, 'Game opened on another device'));
    await userEvent.click(await screen.findByRole('button', { name: 'Watch here' }));

    await waitFor(() => expect(FakeWebSocket.instances).toHaveLength(sockets + 1));
    // A new connection is offered again, and answered with the same choice.
    const again = await connected();
    serverSends(SEAT_TAKEN);
    await waitFor(() => expect(again.sent).toEqual([{ type: 'watch' }]));
  });

  it('the end: the result by colour, then the connection closes; Back to lobby', async () => {
    const { socket } = await watchFromLink(publicGame());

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
    const { socket } = await watchFromLink(publicGame({ moves: [E4], firstMoveMsLeft: null }));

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

describe('a public game being played: "Watch this game?" first (backend #222)', () => {
  it('the card names the players; nothing connects until Watch; Back to lobby', async () => {
    backend(watching(publicGame()));
    renderApp('/game/AbCd2345');

    expect(await screen.findByRole('heading', { name: 'Watch this game?' })).toBeInTheDocument();
    expect(screen.getByText('alice (White) against bob (Black)')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Join as player' })).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Back to lobby' })).toHaveAttribute('href', '/lobby');
    expect(FakeWebSocket.instances).toHaveLength(0);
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
    const { socket } = await watchFromLink(publicGame());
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

  it("Watch → connects; the offer is answered with 'watch'; then the spectator view", async () => {
    const user = userEvent.setup();
    backend(preview());
    renderApp('/game/AbCd2345');

    await user.click(await screen.findByRole('button', { name: 'Watch' }));
    expect(screen.getByText('Connecting to the game…')).toBeInTheDocument();
    const socket = await connected();
    expect(socket.sent).toEqual([]); // nothing until the server offers
    serverSends(SEAT_AVAILABLE);
    await waitFor(() => expect(socket.sent).toEqual([{ type: 'watch' }]));
    serverSends(asSpectator(publicGame({ status: 'waiting', black: null, firstMoveMsLeft: null })));

    expect(await screen.findByText('Waiting for an opponent.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Join as player' })).toBeInTheDocument();
  });

  it("Join as player → 'join' on the connection → the player view; no HTTP join", async () => {
    const user = userEvent.setup();
    const requests = backend(preview());
    renderApp('/game/AbCd2345');

    await user.click(await screen.findByRole('button', { name: 'Join as player' }));
    const socket = await connected();
    serverSends(SEAT_AVAILABLE);
    await waitFor(() => expect(socket.sent).toEqual([{ type: 'join' }]));
    expect(screen.getByText('Joining…')).toBeInTheDocument();
    serverSends({
      type: 'game_state',
      game: publicGame({ black: CAROL }),
      role: 'player',
      yourColor: 'black',
    });

    expect(await screen.findByRole('button', { name: /Resign/ })).toBeInTheDocument();
    expect(requests.filter((r) => r.method !== 'GET')).toEqual([]);
  });

  it('someone else was faster (seat_taken) → asked again, then watching it with the notice', async () => {
    const user = userEvent.setup();
    backend(preview());
    renderApp('/game/AbCd2345');

    await user.click(await screen.findByRole('button', { name: 'Join as player' }));
    const socket = await connected();
    serverSends(SEAT_TAKEN);

    expect(
      await screen.findByText('Someone just took the seat. You can still watch.'),
    ).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Watch this game?' })).toBeInTheDocument();
    expect(socket.sent).toEqual([]);
    await user.click(screen.getByRole('button', { name: 'Watch' }));
    await waitFor(() => expect(socket.sent).toEqual([{ type: 'watch' }]));
    serverSends(asSpectator(publicGame()));

    expect(await screen.findByText(/You’re watching this game/)).toBeInTheDocument();
    expect(
      screen.getByText('Someone just took the seat. You can still watch.'),
    ).toBeInTheDocument();
  });
});

describe('a waiting private game: asked first (backend #222)', () => {
  const privatePreview = preview({ visibility: 'private', canWatch: false });

  it('"Join this game?" with no Watch; nothing connects until Join as player', async () => {
    backend(privatePreview);
    renderApp('/game/AbCd2345');

    expect(await screen.findByRole('heading', { name: 'Join this game?' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Watch' })).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Back to lobby' })).toHaveAttribute('href', '/lobby');
    expect(FakeWebSocket.instances).toHaveLength(0);
  });

  it("Join as player → 'join' → the player view", async () => {
    const user = userEvent.setup();
    backend(privatePreview);
    renderApp('/game/AbCd2345');

    await user.click(await screen.findByRole('button', { name: 'Join as player' }));
    const socket = await connected();
    serverSends({ type: 'seat_available', canWatch: false });
    await waitFor(() => expect(socket.sent).toEqual([{ type: 'join' }]));
    serverSends({ type: 'game_state', game: sampleGame(), role: 'player', yourColor: 'black' });

    expect(await screen.findByRole('button', { name: /Resign/ })).toBeInTheDocument();
  });

  it('someone else was faster (GAME_FULL, then 4403) → "Someone just took the seat"; no reconnect', async () => {
    const user = userEvent.setup();
    backend(privatePreview);
    renderApp('/game/AbCd2345');

    await user.click(await screen.findByRole('button', { name: 'Join as player' }));
    const socket = await connected();
    serverSends({ type: 'seat_available', canWatch: false });
    await waitFor(() => expect(socket.sent).toEqual([{ type: 'join' }]));
    serverSends({ type: 'error', code: 'GAME_FULL', message: 'Someone just took the seat' });
    act(() => socket.drop(4403, 'Game is private'));

    expect(
      await screen.findByText(
        'Someone just took the seat. This game is private, so it can’t be watched.',
      ),
    ).toBeInTheDocument();
    expect(FakeWebSocket.instances).toHaveLength(1);
  });
});

describe('a spectator takes the empty seat (one connection, backend #201)', () => {
  const waiting = () => publicGame({ status: 'waiting', black: null, firstMoveMsLeft: null });

  it("Join as player → 'join' on the same connection → the player view, no reconnect", async () => {
    const user = userEvent.setup();
    const { socket, requests } = await watchFromLink(waiting());

    await user.click(await screen.findByRole('button', { name: 'Join as player' }));
    expect(screen.getByRole('button', { name: /Joining/ })).toBeInTheDocument();
    expect(socket.sent).toEqual([{ type: 'watch' }, { type: 'join' }]);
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
    expect(requests.filter((r) => r.method !== 'GET')).toEqual([]);
  });

  it('GAME_FULL → "Someone just took the seat", and still watching', async () => {
    const user = userEvent.setup();
    await watchFromLink(waiting());

    await user.click(await screen.findByRole('button', { name: 'Join as player' }));
    serverSends({ type: 'error', code: 'GAME_FULL', message: 'Someone just took the seat' });

    expect(
      await screen.findByText('Someone just took the seat. You’re still watching.'),
    ).toBeInTheDocument();
    expect(screen.getByText(/You’re watching this game/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Join as player' })).not.toHaveAttribute(
      'aria-busy',
      'true',
    );
  });

  it('the creator cancels while you watch → "closed before anyone joined"', async () => {
    const { socket } = await watchFromLink(waiting());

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
