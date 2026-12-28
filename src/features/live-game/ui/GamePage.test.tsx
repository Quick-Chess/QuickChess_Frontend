/**
 * F3 and later: the live game page. The test plays the server's part through a fake WebSocket:
 * it sends `game_state` messages and checks what the page shows and what it sends back.
 */
import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  ALICE,
  ALICE_USER,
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
import {
  type GameView,
  type PlayedMove,
  type ServerMessage,
} from '../../../entities/game/index.ts';

beforeEach(() => {
  useFakeWebSocket();
});

/** alice logged in; reading any game (GET /games/:id) returns `game` with alice as `yourColor`. */
function backend(
  game: GameView,
  yourColor: 'white' | 'black' = 'white',
  extra: (request: SentRequest) => FakeResponse | undefined = () => undefined,
) {
  return fakeBackend((request) => {
    const answer = extra(request);
    if (answer) return answer;
    if (request.path === '/me') return { status: 200, body: { user: ALICE_USER } };
    if (request.path === '/me/game') return { status: 200, body: null };
    if (/^\/games\/\w+$/.test(request.path)) {
      const gameId = request.path.split('/')[2];
      return { status: 200, body: { ...game, gameId, yourColor } };
    }
    return undefined;
  });
}

/** Open the game page and let the fake server accept the connection. */
async function openGame(
  game: GameView = sampleGame(),
  yourColor: 'white' | 'black' = 'white',
  extra?: (request: SentRequest) => FakeResponse | undefined,
) {
  backend(game, yourColor, extra);
  renderApp(`/game/${game.gameId}`);
  // The socket is opened by an effect, which React may run a moment after showing the page.
  await waitFor(() => expect(FakeWebSocket.instances).not.toHaveLength(0));
  const socket = lastSocket();
  act(() => socket.open());
  act(() => socket.receive({ type: 'authenticated', player: ALICE }));
  return socket;
}

function serverSends(message: ServerMessage) {
  act(() => lastSocket().receive(message));
}

/** The server's new state for the game, as alice (white unless said otherwise). */
function stateIs(game: GameView, yourColor: 'white' | 'black' = 'white') {
  serverSends({ type: 'game_state', game, yourColor });
}

const E4: PlayedMove = { color: 'white', from: 'e2', to: 'e4', san: 'e4', clockMsLeft: 600_000 };
const E5: PlayedMove = { color: 'black', from: 'e7', to: 'e5', san: 'e5', clockMsLeft: 600_000 };
const AFTER_E4 = 'rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1';

/** GET /me/past-games/AbCd2345: the game as saved (1. e4, then Black resigned). */
function savedGame() {
  return {
    gameId: 'AbCd2345',
    white: { name: 'alice' },
    black: { name: 'bob' },
    yourColor: 'white',
    result: { winner: 'white', reason: 'resignation' },
    outcome: 'win',
    timeControl: { initialMs: 600_000, incrementMs: 0 },
    finalClock: { whiteMs: 600_000, blackMs: 600_000 },
    finalFen: 'rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1',
    movesPlayed: 1,
    moves: [E4],
    rematchOf: null,
    createdAt: '2026-12-01T09:50:00.000Z',
    startedAt: '2026-12-01T09:51:00.000Z',
    endedAt: '2026-12-01T10:00:00.000Z',
  };
}

function square(name: string): HTMLElement {
  const element = document.querySelector<HTMLElement>(`[data-square="${name}"]`);
  if (!element) throw new Error(`No square ${name}`);
  return element;
}

describe('opening the page', () => {
  it("reads the game (GET, no join), then connects to the game's own URL; nothing to send to start", async () => {
    const socket = await openGame();

    expect(socket.url).toBe(`ws://${window.location.host}/ws/games/AbCd2345`);
    expect(socket.sent).toEqual([]);
  });

  it('a game that is not live and not saved → "Game not found. Try refreshing the page." (the header has the way back)', async () => {
    const requests = backend(sampleGame(), 'white', (request) =>
      /^\/games\/\w+$/.test(request.path) || request.path === '/me/past-games/AbCd2345'
        ? { status: 404, body: errorBody('GAME_NOT_FOUND', 'Game not found') }
        : undefined,
    );
    renderApp('/game/AbCd2345');

    expect(await screen.findByText('Game not found. Try refreshing the page.')).toBeInTheDocument();
    // Asked once: a 404 is never retried (backend #177).
    expect(requests.filter((r) => r.path === '/me/past-games/AbCd2345')).toHaveLength(1);
    expect(screen.queryByRole('link', { name: /Back to/ })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Back' })).toBeInTheDocument();
  });

  it('reading the game is refused for the session (401) → the login screen says why; no connection', async () => {
    backend(sampleGame(), 'white', (request) => {
      if (request.path === '/api/auth/sign-out') return { status: 204 };
      return /^\/games\/\w+$/.test(request.path)
        ? { status: 401, body: errorBody('SIGNED_IN_ELSEWHERE', 'Signed in on another device') }
        : undefined;
    });
    renderApp('/game/AbCd2345');

    expect(await screen.findByText(/You signed in on another device/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Log in' })).toBeInTheDocument();
    expect(FakeWebSocket.instances).toHaveLength(0);
  });

  it('no longer live but one of your saved games → the replay opens instead', async () => {
    backend(sampleGame(), 'white', (request) => {
      if (/^\/games\/\w+$/.test(request.path)) {
        return { status: 404, body: errorBody('GAME_NOT_FOUND', 'Game not found') };
      }
      if (request.path === '/me/past-games/AbCd2345') return { status: 200, body: savedGame() };
      return undefined;
    });
    renderApp('/game/AbCd2345');

    expect(await screen.findByText('Move 1 of 1')).toBeInTheDocument();
    expect(FakeWebSocket.instances).toHaveLength(0); // no live connection for a finished game
  });

  it('shows both players, the clocks, whose move it is, and the opening-move rule', async () => {
    await openGame();

    expect(screen.getByText('bob')).toBeInTheDocument();
    expect(screen.getByText(/— you/)).toBeInTheDocument();
    expect(screen.getAllByText('10:00')).toHaveLength(2);
    expect(screen.getByText('Your move.')).toBeInTheDocument();
    expect(screen.getByText(/Make your first move within 60 s, or you lose\./)).toBeInTheDocument();
  });

  it('waiting for an opponent', async () => {
    await openGame(sampleGame({ status: 'waiting', black: null, firstMoveMsLeft: null }));

    expect(screen.getByText('Waiting for an opponent. Send them the link.')).toBeInTheDocument();
    expect(screen.getByText('waiting for opponent…')).toBeInTheDocument();
  });
});

describe('leaving a game nobody has joined', () => {
  const waiting = () => sampleGame({ status: 'waiting', black: null, firstMoveMsLeft: null });

  /** You (White) created a game from the lobby and wait on its page. `cancel` answers DELETE. */
  async function waitingGame(cancel: FakeResponse = { status: 204 }) {
    const requests = backend(waiting(), 'white', (request) =>
      request.method === 'DELETE' ? cancel : undefined,
    );
    const { router } = renderApp('/game/AbCd2345', ['/lobby']);
    await waitFor(() => expect(FakeWebSocket.instances).not.toHaveLength(0));
    act(() => lastSocket().open());
    act(() => lastSocket().receive({ type: 'authenticated', player: ALICE }));
    return { requests, router };
  }

  const goBack = (router: { navigate(to: number): Promise<void> }) =>
    act(() => router.navigate(-1));
  const deletes = (requests: SentRequest[]) => requests.filter((r) => r.method === 'DELETE');

  it('Back → asks first; "Stay and wait" stays on the game, nothing cancelled', async () => {
    const { requests, router } = await waitingGame();
    const user = userEvent.setup();

    await goBack(router);

    const dialog = screen.getByRole('alertdialog', { name: 'Leave and cancel this game?' });
    expect(dialog).toHaveTextContent(
      'Nobody has joined yet. If you leave now, the game is cancelled and the link you shared will stop working.',
    );
    await user.click(within(dialog).getByRole('button', { name: 'Stay and wait' }));

    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
    expect(screen.getByRole('heading', { name: /Game AbCd2345/ })).toBeInTheDocument();
    expect(deletes(requests)).toEqual([]);
  });

  it('"Cancel game and leave" when the 4000 close arrives before the answer → still leaves (#142)', async () => {
    // The backend closes the game's socket while it handles DELETE /games/:id, so the close
    // usually reaches the browser first.
    const { requests, router } = await waitingGame({ status: 204 });
    const user = userEvent.setup();
    let answer!: () => void;
    const answered = new Promise<void>((resolve) => {
      answer = resolve;
    });
    const fetchBefore = globalThis.fetch;
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string, init: RequestInit = {}) => {
        if (init.method === 'DELETE') {
          act(() => lastSocket().drop(4000, 'Game ended'));
          await answered;
        }
        return fetchBefore(url, init);
      }),
    );

    await goBack(router);
    await user.click(screen.getByRole('button', { name: 'Cancel game and leave' }));
    await act(async () => answer());

    expect(await screen.findByRole('heading', { name: 'Lobby' })).toBeInTheDocument();
    expect(deletes(requests)).toHaveLength(1);
  });

  it('the 4000 close arrives, then the cancel fails → the question closes and Back works (#142)', async () => {
    const { router } = await waitingGame({
      status: 500,
      body: { error: { code: 'INTERNAL_ERROR', message: 'Something went wrong' } },
    });
    const user = userEvent.setup();
    const fetchBefore = globalThis.fetch;
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string, init: RequestInit = {}) => {
        if (init.method === 'DELETE') act(() => lastSocket().drop(4000, 'Game ended'));
        return fetchBefore(url, init);
      }),
    );

    await goBack(router);
    await user.click(screen.getByRole('button', { name: 'Cancel game and leave' }));
    await waitFor(() => expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument());

    await goBack(router);
    expect(await screen.findByRole('heading', { name: 'Lobby' })).toBeInTheDocument();
  });

  it('the game was closed on the server (4000) → Back leaves without asking, nothing cancelled', async () => {
    const { requests, router } = await waitingGame();
    act(() => lastSocket().drop(4000, 'Game ended'));

    await goBack(router);

    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: /Game AbCd2345/ })).not.toBeInTheDocument();
    expect(deletes(requests)).toEqual([]);
  });

  it('"Cancel game and leave" → the game is cancelled on the server, then back', async () => {
    const { requests, router } = await waitingGame();
    const user = userEvent.setup();

    await goBack(router);
    await user.click(screen.getByRole('button', { name: 'Cancel game and leave' }));

    expect(await screen.findByRole('heading', { name: 'Lobby' })).toBeInTheDocument();
    expect(deletes(requests)).toEqual([
      expect.objectContaining({ path: '/games/AbCd2345', withCookies: true }),
    ]);
  });

  it('any link out of the page (e.g. the logo) asks too', async () => {
    await waitingGame();
    const user = userEvent.setup();

    await user.click(screen.getByRole('link', { name: 'QuickChess' }));

    expect(screen.getByRole('alertdialog', { name: 'Leave and cancel this game?' })).toBeVisible();
  });

  it('the opponent joined just before the cancel arrived → stays, game on', async () => {
    const { router } = await waitingGame({
      status: 409,
      body: errorBody('GAME_NOT_WAITING', 'Your opponent has already joined this game'),
    });
    const user = userEvent.setup();

    await goBack(router);
    await user.click(screen.getByRole('button', { name: 'Cancel game and leave' }));

    await waitFor(() => expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument());
    expect(screen.getByRole('heading', { name: /Game AbCd2345/ })).toBeInTheDocument();
  });

  it('the server cannot be reached → said in the dialog, still on the game', async () => {
    const { router } = await waitingGame({ status: 502 });
    const user = userEvent.setup();

    await goBack(router);
    await user.click(screen.getByRole('button', { name: 'Cancel game and leave' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('Could not cancel the game.');
    expect(screen.getByRole('alertdialog')).toBeInTheDocument();
  });

  it('"Log out" is not held up by the question: straight to the login screen', async () => {
    await waitingGame();
    const user = userEvent.setup();

    await user.click(screen.getByRole('button', { name: 'Log out' }));

    expect(await screen.findByRole('heading', { name: 'Log in' })).toBeInTheDocument();
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
  });

  it('once the opponent has joined, Back asks the "leave the game" question instead, cancelling nothing', async () => {
    const { requests, router } = await waitingGame();
    stateIs(sampleGame());

    await goBack(router);

    expect(screen.getByRole('alertdialog', { name: 'Leave the game?' })).toBeVisible();
    expect(deletes(requests)).toEqual([]);
  });
});

describe('leaving a game being played (GitHub issue #74)', () => {
  /** You (White) play a game you opened from the lobby. */
  async function activeGame() {
    const requests = backend(sampleGame());
    const { router } = renderApp('/game/AbCd2345', ['/lobby']);
    await waitFor(() => expect(FakeWebSocket.instances).not.toHaveLength(0));
    act(() => lastSocket().open());
    act(() => lastSocket().receive({ type: 'authenticated', player: ALICE }));
    stateIs(sampleGame());
    return { requests, router };
  }

  const goBack = (router: { navigate(to: number): Promise<void> }) =>
    act(() => router.navigate(-1));

  it('Back → "Leave the game? If you\'re not back within 1 minute, you lose." with Stay focused', async () => {
    const { router } = await activeGame();

    await goBack(router);

    const dialog = screen.getByRole('alertdialog', { name: 'Leave the game?' });
    expect(dialog).toHaveTextContent("If you're not back within 1 minute, you lose.");
    expect(within(dialog).getByRole('button', { name: 'Stay' })).toHaveFocus();
  });

  it('Stay keeps the game; Leave goes back', async () => {
    const { router } = await activeGame();
    const user = userEvent.setup();

    await goBack(router);
    await user.click(screen.getByRole('button', { name: 'Stay' }));
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
    expect(screen.getByRole('heading', { name: /Game/ })).toBeInTheDocument();

    await goBack(router);
    await user.click(screen.getByRole('button', { name: 'Leave' }));
    expect(await screen.findByRole('heading', { name: 'Lobby' })).toBeInTheDocument();
  });

  it('the game ends while the question is open → it closes and the player stays', async () => {
    const { router } = await activeGame();
    await goBack(router);
    expect(screen.getByRole('alertdialog', { name: 'Leave the game?' })).toBeVisible();

    stateIs(
      sampleGame({
        status: 'finished',
        result: { winner: 'white', reason: 'resignation' },
        firstMoveMsLeft: null,
      }),
    );

    expect(screen.queryByRole('alertdialog', { name: 'Leave the game?' })).not.toBeInTheDocument();
  });
});

describe('moves', () => {
  it('click a piece, then a square → the move is sent', async () => {
    const socket = await openGame();
    const user = userEvent.setup();

    await user.click(square('e2'));
    await user.click(square('e4'));

    expect(socket.sent.at(-1)).toEqual({ type: 'move', from: 'e2', to: 'e4' });
  });

  it("can't move on the opponent's turn", async () => {
    const socket = await openGame(sampleGame(), 'black');
    const user = userEvent.setup();

    await user.click(square('e7'));
    await user.click(square('e5'));

    expect(socket.sentTypes()).not.toContain('move');
  });

  it('during the game there is no move list (only the board)', async () => {
    await openGame();

    stateIs(sampleGame({ moves: [E4, E5], turn: 'white', firstMoveMsLeft: null }));

    expect(screen.queryByRole('list', { name: 'Moves' })).not.toBeInTheDocument();
    expect(screen.queryByText(/Pawn e2 to e4/)).not.toBeInTheDocument();
  });

  it('a refused move → the reason, in plain words', async () => {
    await openGame();

    serverSends({ type: 'error', code: 'NOT_YOUR_TURN', message: 'x' });

    expect(screen.getByRole('alert')).toHaveTextContent("It's your opponent's turn.");
  });

  it('check is announced', async () => {
    await openGame();

    stateIs(
      sampleGame({
        turn: 'white',
        moves: [E4, { color: 'black', from: 'd8', to: 'h4', san: 'Qxf2+', clockMsLeft: 600_000 }],
        firstMoveMsLeft: null,
      }),
    );

    expect(screen.getByText('Check! Your king is attacked. Your move.')).toBeInTheDocument();
  });

  it('giving check → no warning for you, just whose move it is', async () => {
    await openGame(sampleGame(), 'black');

    stateIs(
      sampleGame({
        turn: 'white',
        moves: [E4, { color: 'black', from: 'd8', to: 'h4', san: 'Qxf2+', clockMsLeft: 600_000 }],
        firstMoveMsLeft: null,
      }),
      'black',
    );

    expect(screen.getByText('White to move.')).not.toHaveClass('bg-red-900/60');
    expect(screen.queryByText(/Check!/)).not.toBeInTheDocument();
  });
});

describe('a move on its way (GitHub issue #1)', () => {
  /** The piece on a square ("wP"), or null. */
  const pieceOn = (name: string) =>
    square(name).querySelector('[data-piece]')?.getAttribute('data-piece') ?? null;
  const sentMoves = (socket: FakeWebSocket) => socket.sent.filter((m) => m.type === 'move');

  async function playE4(socket: FakeWebSocket) {
    const user = userEvent.setup();
    await user.click(square('e2'));
    await user.click(square('e4'));
    expect(sentMoves(socket)).toHaveLength(1);
    return user;
  }

  it('shows at once, and the board stays locked until the server answers', async () => {
    const socket = await openGame();
    const user = await playE4(socket);

    await waitFor(() => expect(pieceOn('e4')).toBe('wP'));
    await waitFor(() => expect(pieceOn('e2')).toBeNull());
    await user.click(square('d2'));
    await user.click(square('d4'));
    expect(sentMoves(socket)).toHaveLength(1);
  });

  it('a state about something else (a spectator) keeps it: the piece does not jump back', async () => {
    const socket = await openGame();
    await playE4(socket);

    stateIs(sampleGame({ spectators: 1 }));

    await waitFor(() => expect(pieceOn('e4')).toBe('wP'));
    // Still locked: the move is still on its way.
    const user = userEvent.setup();
    await user.click(square('d2'));
    await user.click(square('d4'));
    expect(sentMoves(socket)).toHaveLength(1);
    expect(screen.queryByText('Move not delivered. Try again.')).not.toBeInTheDocument();
  });

  it('lost in a reconnect: the state after it has no move → the piece goes back, you can move again', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const socket = await openGame();
    await playE4(socket);

    act(() => socket.drop(1006));
    act(() => vi.advanceTimersByTime(1_000));
    const back = lastSocket();
    act(() => back.open());
    act(() => back.receive({ type: 'authenticated', player: ALICE }));
    stateIs(sampleGame());

    await waitFor(() => expect(pieceOn('e2')).toBe('wP'));
    await waitFor(() => expect(pieceOn('e4')).toBeNull());
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    await user.click(square('d2'));
    await user.click(square('d4'));
    expect(sentMoves(back)).toEqual([{ type: 'move', from: 'd2', to: 'd4' }]);
  });

  it('the server got it before the drop: the state after the reconnect has it', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const socket = await openGame();
    await playE4(socket);

    act(() => socket.drop(1006));
    act(() => vi.advanceTimersByTime(1_000));
    const back = lastSocket();
    act(() => back.open());
    act(() => back.receive({ type: 'authenticated', player: ALICE }));
    stateIs(sampleGame({ moves: [E4], turn: 'black', fen: AFTER_E4 }));

    await waitFor(() => expect(pieceOn('e4')).toBe('wP'));
    expect(screen.queryByText('Move not delivered. Try again.')).not.toBeInTheDocument();
  });

  it('a refusal at the same clock time still drops it (a coarse performance.now)', async () => {
    vi.spyOn(performance, 'now').mockReturnValue(1_000);
    const socket = await openGame();
    const user = await playE4(socket);

    serverSends({ type: 'error', code: 'ILLEGAL_MOVE', message: 'x' });

    await waitFor(() => expect(pieceOn('e2')).toBe('wP'));
    await user.click(square('d2'));
    await user.click(square('d4'));
    expect(sentMoves(socket)).toHaveLength(2);
  });

  it('no answer within 5 s → the piece goes back, "Move not delivered", and you can move again', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const socket = await openGame();
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    await user.click(square('e2'));
    await user.click(square('e4'));

    act(() => vi.advanceTimersByTime(4_000));
    await waitFor(() => expect(pieceOn('e4')).toBe('wP'));
    act(() => vi.advanceTimersByTime(1_100));

    await waitFor(() => expect(pieceOn('e2')).toBe('wP'));
    expect(screen.getByText('Move not delivered. Try again.')).toBeInTheDocument();
    await user.click(square('e2'));
    await user.click(square('e4'));
    expect(sentMoves(socket)).toHaveLength(2);
    expect(screen.queryByText('Move not delivered. Try again.')).not.toBeInTheDocument();
  });

  it('the answer comes after the 5 s after all: the board shows it and the notice goes', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const socket = await openGame();
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    await user.click(square('e2'));
    await user.click(square('e4'));
    expect(sentMoves(socket)).toHaveLength(1);
    act(() => vi.advanceTimersByTime(5_100));
    expect(screen.getByText('Move not delivered. Try again.')).toBeInTheDocument();

    stateIs(sampleGame({ moves: [E4], turn: 'black', fen: AFTER_E4 }));

    await waitFor(() => expect(pieceOn('e4')).toBe('wP'));
    expect(screen.queryByText('Move not delivered. Try again.')).not.toBeInTheDocument();
  });

  it('Offer draw: a refusal at the same clock time makes it usable again', async () => {
    vi.spyOn(performance, 'now').mockReturnValue(1_000);
    await openGame();
    const user = userEvent.setup();
    stateIs(sampleGame({ moves: [E4], turn: 'black', firstMoveMsLeft: null }));
    await user.click(screen.getByRole('button', { name: 'Offer draw' }));
    expect(screen.getByRole('button', { name: 'Offer draw' })).toBeDisabled();

    serverSends({ type: 'error', code: 'DRAW_ALREADY_OFFERED', message: 'x' });

    expect(screen.getByRole('button', { name: 'Offer draw' })).toBeEnabled();
  });
});

describe("until the server accepts the connection ('authenticated', GitHub issue #141)", () => {
  /** The page with its socket open, but not yet accepted by the server. */
  async function openNotAccepted(game: GameView) {
    backend(game);
    renderApp(`/game/${game.gameId}`);
    await waitFor(() => expect(FakeWebSocket.instances).not.toHaveLength(0));
    const socket = lastSocket();
    act(() => socket.open());
    return socket;
  }
  const playing = () => sampleGame({ moves: [E4, E5], turn: 'white', firstMoveMsLeft: null });

  it('no board yet: "Connecting to the game…", and nothing is sent', async () => {
    const socket = await openNotAccepted(playing());

    expect(screen.getByText('Connecting to the game…')).toBeInTheDocument();
    expect(document.querySelector('[data-square]')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Resign' })).not.toBeInTheDocument();
    expect(socket.sent).toEqual([]);
  });

  it("once 'authenticated' arrives: the board, unlocked; a move is sent", async () => {
    const socket = await openNotAccepted(playing());
    act(() => socket.receive({ type: 'authenticated', player: ALICE }));
    const user = userEvent.setup();

    expect(screen.queryByText('Connecting to the game…')).not.toBeInTheDocument();
    expect(screen.getByRole('heading', { name: /Game/ })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Resign' })).toBeEnabled();
    await user.click(square('g1'));
    await user.click(square('f3'));
    expect(socket.sent).toEqual([{ type: 'move', from: 'g1', to: 'f3' }]);
  });

  it('after a drop the board stays, locked, until the new connection is accepted', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const socket = await openGame(playing());
    act(() => socket.drop(1006));
    act(() => vi.advanceTimersByTime(1_000));
    const back = lastSocket();
    act(() => back.open());

    expect(document.querySelector('[data-square]')).not.toBeNull();
    expect(screen.getByRole('button', { name: 'Resign' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Offer draw' })).toBeDisabled();
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    // The board itself is locked: a piece can't be picked up (no dots on where it could go).
    await user.click(square('g1'));
    expect(square('f3').querySelector(':scope > div')?.getAttribute('style') ?? '').not.toContain(
      'radial-gradient',
    );
    await user.click(square('f3'));
    expect(back.sent).toEqual([]);

    act(() => back.receive({ type: 'authenticated', player: ALICE }));
    expect(screen.getByRole('button', { name: 'Resign' })).toBeEnabled();
  });

  it("the opponent's draw offer can't be answered while reconnecting", async () => {
    const socket = await openGame(
      sampleGame({ moves: [E4], turn: 'black', drawOffer: 'black', firstMoveMsLeft: null }),
    );
    act(() => socket.drop(1006));

    expect(screen.getByRole('button', { name: 'Accept' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Decline' })).toBeDisabled();
  });
});

describe('phones (#67)', () => {
  it('the actions sit in one toolbar (the bottom bar on phones) while the game is on', async () => {
    await openGame();
    const bar = screen.getByRole('toolbar', { name: 'Game actions' });
    expect(within(bar).getByRole('button', { name: 'Resign' })).toBeInTheDocument();
    expect(within(bar).getByRole('button', { name: 'Offer draw' })).toBeInTheDocument();
    // Fixed at the bottom on phones, back in the side panel from md and on sideways phones.
    expect(bar).toHaveClass('fixed', 'bottom-0', 'md:static', 'short-landscape:static');

    stateIs(
      sampleGame({
        status: 'finished',
        result: { winner: 'white', reason: 'resignation' },
        clock: { whiteMs: 1000, blackMs: 1000, running: null },
      }),
    );
    expect(screen.queryByRole('toolbar', { name: 'Game actions' })).not.toBeInTheDocument();
  });

  it('the board keeps its square space and takes touches for itself', async () => {
    await openGame();
    expect(screen.getByTestId('board')).toHaveClass('board-surface', 'aspect-square', 'w-full');
  });

  it('a running clock under 10 s is marked critical', async () => {
    await openGame();
    stateIs(
      sampleGame({
        moves: [E4],
        turn: 'black',
        firstMoveMsLeft: null,
        clock: { whiteMs: 600_000, blackMs: 8_000, running: 'black' },
      }),
    );
    expect(document.querySelector('[data-urgency="critical"]')).toHaveClass('bg-red-600');
  });
});

describe('resign and draw', () => {
  it('resign asks first, then sends', async () => {
    const socket = await openGame();
    const user = userEvent.setup();

    await user.click(screen.getByRole('button', { name: 'Resign' }));
    expect(socket.sentTypes()).not.toContain('resign');
    await user.click(screen.getByRole('button', { name: 'Yes, resign' }));

    expect(socket.sent.at(-1)).toEqual({ type: 'resign' });
  });

  it('"Offer draw" is disabled until the first move, then sends the offer', async () => {
    const socket = await openGame();
    const user = userEvent.setup();

    expect(screen.getByRole('button', { name: 'Offer draw' })).toBeDisabled();

    stateIs(sampleGame({ moves: [E4], turn: 'black', firstMoveMsLeft: null }));
    await user.click(screen.getByRole('button', { name: 'Offer draw' }));

    expect(socket.sent.at(-1)).toEqual({ type: 'offer_draw' });
  });

  it("while answering the opponent's offer there is no Resign; after declining it's back", async () => {
    const socket = await openGame();
    const user = userEvent.setup();
    const opened = { moves: [E4, E5], firstMoveMsLeft: null };

    stateIs(sampleGame({ ...opened, drawOffer: 'black' }));
    expect(screen.queryByRole('button', { name: 'Resign' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Offer draw' })).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Decline' }));
    expect(socket.sent.at(-1)).toEqual({ type: 'decline_draw' });
    stateIs(sampleGame({ ...opened, drawOffer: null }));

    expect(screen.getByRole('button', { name: 'Resign' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Offer draw' })).toBeEnabled();
  });

  it('a draw offer arriving while "Resign this game?" is open closes it; it doesn\'t come back by itself (#51)', async () => {
    const socket = await openGame();
    const user = userEvent.setup();
    const opened = { moves: [E4, E5], firstMoveMsLeft: null };
    stateIs(sampleGame(opened));
    await user.click(screen.getByRole('button', { name: 'Resign' }));
    expect(screen.getByRole('alertdialog', { name: 'Resign this game?' })).toBeInTheDocument();

    stateIs(sampleGame({ ...opened, drawOffer: 'black' }));
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
    stateIs(sampleGame({ ...opened, drawOffer: null }));

    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
    expect(socket.sentTypes()).not.toContain('resign');
  });

  it('your own offer waiting for an answer → Resign stays', async () => {
    await openGame();

    stateIs(sampleGame({ moves: [E4], turn: 'black', firstMoveMsLeft: null, drawOffer: 'white' }));

    expect(screen.getByText('You offered a draw. Waiting for an answer…')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Resign' })).toBeInTheDocument();
  });

  it("the opponent's draw offer can be accepted", async () => {
    const socket = await openGame();
    const user = userEvent.setup();

    stateIs(sampleGame({ drawOffer: 'black' }));
    expect(screen.getByText('Your opponent offers a draw.')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Accept' }));

    expect(socket.sent.at(-1)).toEqual({ type: 'accept_draw' });
  });
});

describe('game over', () => {
  const won = (overrides: Partial<GameView> = {}) =>
    sampleGame({
      status: 'finished',
      result: { winner: 'white', reason: 'checkmate' },
      firstMoveMsLeft: null,
      ...overrides,
    });

  it('a panel over the board: the headline, then one short reason (nothing said twice)', async () => {
    await openGame();

    stateIs(won());

    const panel = screen.getByRole('alertdialog', { name: 'Game over' });
    expect(panel).toHaveTextContent(/^You wonCheckmate\./);
    // The status line beside the board says both in one sentence.
    expect(screen.getByText('You won. Checkmate.')).toBeInTheDocument();
  });

  it("White didn't play the opening move → plain words, not the rule", async () => {
    await openGame(sampleGame(), 'black');

    stateIs(won({ result: { winner: 'black', reason: 'no_first_move' } }), 'black');

    const panel = screen.getByRole('alertdialog', { name: 'Game over' });
    expect(panel).toHaveTextContent("You wonWhite didn't make a move.");
    expect(panel).not.toHaveTextContent(/60 seconds|opening move/);
  });

  it('"View board" opens the saved game from Past games (backend #177)', async () => {
    await openGame(sampleGame(), 'white', (request) =>
      request.path === '/me/past-games/AbCd2345' ? { status: 200, body: savedGame() } : undefined,
    );
    const user = userEvent.setup();
    stateIs(won());

    await user.click(screen.getByRole('button', { name: 'View board' }));

    // The saved game's page (its move strip), read from the database.
    expect(await screen.findByText('Move 1 of 1')).toBeInTheDocument();
  });

  it('a public game: who can see it, and Copy replay link copies /games/<id>/replay (#182)', async () => {
    const writeText = vi.fn(async () => {});
    vi.stubGlobal('navigator', { ...navigator, clipboard: { writeText } });
    await openGame(sampleGame({ visibility: 'public' }));

    stateIs(won({ visibility: 'public' }));

    const panel = screen.getByRole('alertdialog', { name: 'Game over' });
    expect(within(panel).getByText('Spectators On').parentElement).toHaveTextContent(
      'Spectators On · on both players’ profiles',
    );
    await act(async () => {
      fireEvent.click(within(panel).getByRole('button', { name: 'Copy replay link' }));
    });
    expect(writeText).toHaveBeenCalledWith(`${window.location.origin}/games/AbCd2345/replay`);
    expect(within(panel).getByRole('button', { name: 'Replay link copied' })).toBeInTheDocument();
  });

  it('a private game: says only the two players see it; no replay link (#182)', async () => {
    await openGame();

    stateIs(won());

    const panel = screen.getByRole('alertdialog', { name: 'Game over' });
    expect(within(panel).getByText('Spectators Off').parentElement).toHaveTextContent(
      'Spectators Off · only you two can see it',
    );
    expect(within(panel).queryByRole('button', { name: /replay link/ })).not.toBeInTheDocument();
  });

  it('saved (game_saved, backend #221): says it is in your past games; View board as before', async () => {
    await openGame(sampleGame({ visibility: 'public' }));
    stateIs(won({ visibility: 'public' }));

    serverSends({ type: 'game_saved', saved: true });

    const panel = screen.getByRole('alertdialog', { name: 'Game over' });
    expect(await within(panel).findByText('Saved in your past games.')).toBeInTheDocument();
    expect(within(panel).getByRole('button', { name: 'View board' })).toBeInTheDocument();
    expect(within(panel).getByRole('button', { name: 'Copy replay link' })).toBeInTheDocument();
  });

  it('not saved (#221): says so; Close keeps the final board; no visibility or replay link', async () => {
    const requests = backend(sampleGame({ visibility: 'public' }), 'white');
    renderApp('/game/AbCd2345', ['/lobby']);
    await waitFor(() => expect(FakeWebSocket.instances).not.toHaveLength(0));
    act(() => lastSocket().open());
    act(() => lastSocket().receive({ type: 'authenticated', player: ALICE }));
    const user = userEvent.setup();
    stateIs(won({ visibility: 'public' }));

    serverSends({ type: 'game_saved', saved: false });

    const panel = screen.getByRole('alertdialog', { name: 'Game over' });
    expect(
      await within(panel).findByText(
        /This game could not be saved, so it isn’t in your past games/,
      ),
    ).toBeInTheDocument();
    expect(within(panel).queryByText('Spectators On')).not.toBeInTheDocument();
    expect(within(panel).queryByRole('button', { name: /replay link/ })).not.toBeInTheDocument();

    await user.click(within(panel).getByRole('button', { name: 'Close' }));
    expect(screen.queryByRole('alertdialog', { name: 'Game over' })).not.toBeInTheDocument();
    expect(requests.some((r) => r.path.startsWith('/me/past-games'))).toBe(false);
  });

  it('an older server sends no save status: the panel is as before', async () => {
    await openGame();
    stateIs(won());

    const panel = screen.getByRole('alertdialog', { name: 'Game over' });
    expect(within(panel).queryByText(/past games/)).not.toBeInTheDocument();
    expect(within(panel).getByRole('button', { name: 'View board' })).toBeInTheDocument();
  });

  it('the players’ names open their profiles (#182)', async () => {
    await openGame();
    expect(screen.getByRole('link', { name: 'bob' })).toHaveAttribute('href', '/players/bob');
    expect(screen.getByRole('link', { name: 'alice' })).toHaveAttribute('href', '/players/alice');
  });

  it('the panel offers "View board" and "Back to lobby" only: no rematch, no new game (backend #177)', async () => {
    await openGame();

    stateIs(won());

    const panel = screen.getByRole('alertdialog', { name: 'Game over' });
    expect(
      within(panel)
        .getAllByRole('button')
        .map((button) => button.textContent),
    ).toEqual(['View board']);
    expect(within(panel).getByRole('link', { name: 'Back to lobby' })).toHaveAttribute(
      'href',
      '/lobby',
    );
  });

  it('a click on the dark area around the panel opens the saved game; a click inside the panel does not', async () => {
    await openGame(sampleGame(), 'white', (request) =>
      request.path === '/me/past-games/AbCd2345' ? { status: 200, body: savedGame() } : undefined,
    );
    const user = userEvent.setup();
    stateIs(won());
    const panel = screen.getByRole('alertdialog', { name: 'Game over' });

    await user.click(within(panel).getByText('Checkmate.'));
    expect(screen.getByRole('alertdialog', { name: 'Game over' })).toBeInTheDocument();

    await user.click(panel);
    expect(await screen.findByText('Move 1 of 1')).toBeInTheDocument();
  });

  it('Escape on the panel (what the Android back button sends) opens the saved game', async () => {
    await openGame(sampleGame(), 'white', (request) =>
      request.path === '/me/past-games/AbCd2345' ? { status: 200, body: savedGame() } : undefined,
    );
    stateIs(won());

    fireEvent.keyDown(screen.getByRole('alertdialog', { name: 'Game over' }), { key: 'Escape' });

    expect(await screen.findByText('Move 1 of 1')).toBeInTheDocument();
  });

  it('"View board" on a game that is not saved → "Game not found. Try refreshing the page." after one request', async () => {
    let asked = 0;
    await openGame(sampleGame(), 'white', (request) => {
      if (request.path !== '/me/past-games/AbCd2345') return undefined;
      asked += 1;
      return { status: 404, body: errorBody('GAME_NOT_FOUND', 'Game not found') };
    });
    const user = userEvent.setup();
    stateIs(won());

    await user.click(screen.getByRole('button', { name: 'View board' }));

    expect(await screen.findByText('Game not found. Try refreshing the page.')).toBeInTheDocument();
    expect(asked).toBe(1);
  });

  it('absent player endings say who was absent', async () => {
    await openGame();

    stateIs(won({ result: { winner: 'white', reason: 'disconnected' } }));

    expect(screen.getByRole('alertdialog')).toHaveTextContent('Black left the game.');
  });
});

describe('Offer draw: one request per click', () => {
  const count = (socket: FakeWebSocket, type: string) =>
    socket.sentTypes().filter((sent) => sent === type).length;
  const opened = { moves: [E4], turn: 'black' as const, firstMoveMsLeft: null };

  it('a double click on "Offer draw" sends one offer; the button waits for the reply', async () => {
    const socket = await openGame();
    const user = userEvent.setup();
    stateIs(sampleGame(opened));

    await user.dblClick(screen.getByRole('button', { name: 'Offer draw' }));

    expect(count(socket, 'offer_draw')).toBe(1);
    expect(screen.getByRole('button', { name: 'Offer draw' })).toBeDisabled();
  });

  it('an error reply (e.g. the server refused) makes the button usable again', async () => {
    const socket = await openGame();
    const user = userEvent.setup();
    stateIs(sampleGame(opened));
    await user.click(screen.getByRole('button', { name: 'Offer draw' }));

    serverSends({ type: 'error', code: 'DRAW_ALREADY_OFFERED', message: 'x' });
    expect(screen.getByRole('button', { name: 'Offer draw' })).toBeEnabled();

    await user.click(screen.getByRole('button', { name: 'Offer draw' }));
    expect(count(socket, 'offer_draw')).toBe(2);
  });

  it('a new game state from the server makes the button usable again', async () => {
    await openGame();
    const user = userEvent.setup();
    stateIs(sampleGame(opened));
    await user.click(screen.getByRole('button', { name: 'Offer draw' }));

    // e.g. the opponent declined straight away: the offer is gone, Offer draw is back.
    stateIs(sampleGame({ ...opened, moves: [E4, E5], turn: 'white' }));

    expect(screen.getByRole('button', { name: 'Offer draw' })).toBeEnabled();
  });
});

describe('switching to another tab or app during the game', () => {
  /** The browser hides or shows the page (tab switch, app minimised, coming back). */
  function pageIs(state: 'hidden' | 'visible') {
    Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => state });
    act(() => {
      document.dispatchEvent(new Event('visibilitychange'));
    });
  }
  afterEach(() => {
    pageIs('visible');
  });

  const playing = () => sampleGame({ moves: [E4, E5], firstMoveMsLeft: null });

  it('hidden → the connection is closed (the server starts the 1-minute countdown), no retries', async () => {
    const socket = await openGame(playing());
    vi.useFakeTimers();

    pageIs('hidden');
    vi.advanceTimersByTime(30_000);

    expect(socket.readyState).toBe(FakeWebSocket.CLOSED);
    expect(FakeWebSocket.instances).toHaveLength(1); // not reconnecting while away
  });

  it('visible again → reconnects at once to the same game; nothing to send', async () => {
    const first = await openGame(playing());
    pageIs('hidden');

    pageIs('visible');

    expect(FakeWebSocket.instances).toHaveLength(2);
    const back = lastSocket();
    expect(back.url).toBe(first.url);
    act(() => back.open());
    act(() => back.receive({ type: 'authenticated', player: ALICE }));
    expect(back.sent).toEqual([]);
  });

  it.each([
    ['waiting for an opponent (sharing the link)', { status: 'waiting', black: null }],
    [
      'after the game (nothing to be away from)',
      { status: 'finished', result: { winner: 'white', reason: 'resignation' } },
    ],
  ] as const)('not while %s: the connection stays open', async (_, overrides) => {
    const socket = await openGame(sampleGame({ ...overrides, firstMoveMsLeft: null }));

    pageIs('hidden');

    expect(socket.readyState).toBe(FakeWebSocket.OPEN);
    expect(FakeWebSocket.instances).toHaveLength(1);
  });
});

describe('connection', () => {
  it("the opponent's reconnect countdown", async () => {
    await openGame();

    stateIs(sampleGame({ disconnectMsLeft: { white: null, black: 45_000 } }));

    expect(screen.getByRole('alert')).toHaveTextContent(
      'Black disconnected. Waiting for them to reconnect… (45 s)',
    );
  });

  it('your own connection drops → warned that you lose if not back within 1 minute', async () => {
    const socket = await openGame();

    act(() => socket.drop());

    expect(screen.getByRole('alert')).toHaveTextContent(
      "Connection lost. Reconnecting… If you're not back within 1 minute, you lose.",
    );
  });

  it('while you are away, your own countdown is shown (#74)', async () => {
    const socket = await openGame();

    act(() => socket.drop());

    expect(screen.getByRole('alert')).toHaveTextContent(/\((60|59) s left\)/);
  });

  it('losing by being away says so plainly (#74)', async () => {
    await openGame();

    stateIs(
      sampleGame({
        status: 'finished',
        result: { winner: 'black', reason: 'disconnected' },
        firstMoveMsLeft: null,
      }),
    );

    expect(screen.getByRole('alertdialog')).toHaveTextContent('You were away for over 1 minute.');
  });

  it('the server rejects the session (4401) → logged out, back to the login screen', async () => {
    const requests = backend(sampleGame());
    renderApp('/game/AbCd2345');
    await waitFor(() => expect(FakeWebSocket.instances).not.toHaveLength(0));

    act(() => lastSocket().drop(4401, 'Unknown or expired session'));

    expect(await screen.findByRole('heading', { name: 'Log in' })).toBeInTheDocument();
    expect(requests.some((r) => r.method === 'POST' && r.path === '/api/auth/sign-out')).toBe(true);
  });

  it('a server restart (1001) still reconnects, after 1 s', async () => {
    const socket = await openGame();
    vi.useFakeTimers();

    act(() => socket.drop(1001, 'Server shutting down'));
    act(() => vi.advanceTimersByTime(1_000));

    expect(FakeWebSocket.instances).toHaveLength(2);
    expect(lastSocket().url).toBe(socket.url);
  });
});

// Backend #86: close codes after which the page never connects to this game again.
describe('the connection ends for good: 4000, 4404, 4429', () => {
  const finished = () =>
    sampleGame({
      status: 'finished',
      result: { winner: 'white', reason: 'resignation' },
      firstMoveMsLeft: null,
    });

  /** Sockets opened to the game AbCd2345, after every retry delay has passed. */
  function socketsToFirstGameLater(): number {
    vi.useFakeTimers();
    act(() => vi.advanceTimersByTime(60_000));
    return FakeWebSocket.instances.filter((s) => s.url.endsWith('/ws/games/AbCd2345')).length;
  }

  it('4000 at the end → the result stays (View board, Back to lobby), no "Reconnecting…", no reconnect', async () => {
    const socket = await openGame();
    stateIs(finished());

    act(() => socket.drop(4000, 'Game ended'));

    const panel = screen.getByRole('alertdialog');
    expect(panel).toHaveTextContent('You won');
    expect(within(panel).getByRole('button', { name: 'View board' })).toBeInTheDocument();
    expect(within(panel).getByRole('link', { name: 'Back to lobby' })).toHaveAttribute(
      'href',
      '/lobby',
    );
    expect(screen.queryByText(/Reconnecting/)).not.toBeInTheDocument();
    expect(socketsToFirstGameLater()).toBe(1);
  });

  it('4000 while waiting for an opponent (game removed) → "This game was closed", no reconnect', async () => {
    const socket = await openGame(
      sampleGame({ status: 'waiting', black: null, firstMoveMsLeft: null }),
    );

    act(() => socket.drop(4000, 'Game ended'));

    expect(screen.getByRole('alert')).toHaveTextContent('This game was closed.');
    expect(screen.getByRole('link', { name: 'Start a new one from the lobby' })).toHaveAttribute(
      'href',
      '/lobby',
    );
    // The side panel no longer says to share the link, and the dead link can't be copied.
    expect(screen.getByText('This game was closed before anyone joined.')).toBeInTheDocument();
    expect(screen.queryByText(/Waiting for an opponent/)).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Copy link/ })).not.toBeInTheDocument();
    expect(socketsToFirstGameLater()).toBe(1);
  });

  it('4404 (e.g. the server restarted) and the game is saved → its replay opens', async () => {
    const socket = await openGame(sampleGame(), 'white', (request) =>
      request.path === '/me/past-games/AbCd2345' ? { status: 200, body: savedGame() } : undefined,
    );

    act(() => socket.drop(4404, 'Game not found'));

    expect(await screen.findByText('Move 1 of 1')).toBeInTheDocument();
    expect(socketsToFirstGameLater()).toBe(1);
  });

  it('4404 and the game is not saved → "Game not found. Try refreshing the page." after one request', async () => {
    let asked = 0;
    const socket = await openGame(sampleGame(), 'white', (request) => {
      if (request.path !== '/me/past-games/AbCd2345') return undefined;
      asked += 1;
      return { status: 404, body: errorBody('GAME_NOT_FOUND', 'Game not found') };
    });

    act(() => socket.drop(4404, 'Game not found'));

    expect(await screen.findByText('Game not found. Try refreshing the page.')).toBeInTheDocument();
    expect(asked).toBe(1);
    expect(socketsToFirstGameLater()).toBe(1);
  });

  it('4429 → "too many actions or open tabs", no reconnect loop', async () => {
    const socket = await openGame();

    act(() => socket.drop(4429, 'Too many messages'));

    expect(screen.getByRole('alert')).toHaveTextContent(
      'Too many actions or open tabs. Wait a moment and reload the page.',
    );
    expect(screen.queryByText(/Reconnecting/)).not.toBeInTheDocument();
    expect(socketsToFirstGameLater()).toBe(1);
  });

  it('4429 during the game → the board and the game buttons are locked, with the 1-minute warning', async () => {
    const socket = await openGame(sampleGame({ moves: [E4, E5], firstMoveMsLeft: null }));
    const user = userEvent.setup();

    act(() => socket.drop(4429, 'Too many messages'));
    await user.click(square('g1'));
    await user.click(square('f3'));

    // No move was even attempted (an attempt would show "The connection … has ended").
    expect(screen.queryByText(/connection to this game has ended/)).not.toBeInTheDocument();
    expect(socket.sentTypes()).not.toContain('move');
    expect(screen.queryByRole('button', { name: 'Resign' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Offer draw' })).not.toBeInTheDocument();
    expect(screen.getByRole('alert')).toHaveTextContent(
      "If no other tab has this game open, you lose unless you're back within 1 minute.",
    );
    expect(screen.queryByText(/Reconnecting/)).not.toBeInTheDocument();
  });

  it('4429 after the game → no 1-minute warning', async () => {
    const socket = await openGame();
    stateIs(finished());

    act(() => socket.drop(4429, 'Too many messages'));

    expect(screen.getByRole('alert')).toHaveTextContent('Too many actions or open tabs.');
    expect(screen.getByRole('alert')).not.toHaveTextContent('1 minute');
  });

  it('after a final close, hiding and showing the page does not reconnect', async () => {
    const socket = await openGame(sampleGame({ moves: [E4, E5], firstMoveMsLeft: null }));
    act(() => socket.drop(4429, 'Too many messages'));

    for (const state of ['hidden', 'visible'] as const) {
      Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => state });
      act(() => {
        document.dispatchEvent(new Event('visibilitychange'));
      });
    }

    expect(FakeWebSocket.instances).toHaveLength(1);
  });
});

describe('signed in on another device during a game (one device per account, backend #163)', () => {
  it('4409 "Signed in on another device" → straight to the login screen, saying so; no reconnect', async () => {
    const requests = backend(sampleGame(), 'white', (request) =>
      request.path === '/api/auth/sign-out' ? { status: 204 } : undefined,
    );
    renderApp('/game/AbCd2345', ['/lobby']);
    await waitFor(() => expect(FakeWebSocket.instances).not.toHaveLength(0));
    act(() => lastSocket().open());
    act(() => lastSocket().receive({ type: 'authenticated', player: ALICE }));
    stateIs(sampleGame());
    const sockets = FakeWebSocket.instances.length;

    act(() => lastSocket().drop(4409, 'Signed in on another device'));

    expect(await screen.findByText(/You signed in on another device/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Log in' })).toBeInTheDocument();
    // Not held up by the "Leave the game?" question; the cookies are removed.
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
    expect(requests.some((r) => r.path === '/api/auth/sign-out')).toBe(true);
    expect(FakeWebSocket.instances).toHaveLength(sockets);
  });
});

describe('opened on another device or tab (one connection per game, backend #220)', () => {
  async function connected() {
    backend(sampleGame(), 'white');
    renderApp('/game/AbCd2345', ['/lobby']);
    await waitFor(() => expect(FakeWebSocket.instances).not.toHaveLength(0));
    act(() => lastSocket().open());
    act(() => lastSocket().receive({ type: 'authenticated', player: ALICE }));
    stateIs(sampleGame());
  }

  it('4410 → says the game is open elsewhere; nothing reconnects by itself', async () => {
    await connected();
    const sockets = FakeWebSocket.instances.length;

    act(() => lastSocket().drop(4410, 'Game opened on another device'));

    expect(
      await screen.findByText(/This game is open on another device or tab/),
    ).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Play here' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Go to the lobby' })).toBeInTheDocument();
    await act(() => new Promise((resolve) => setTimeout(resolve, 50)));
    expect(FakeWebSocket.instances).toHaveLength(sockets);
  });

  it('"Play here" connects again: this tab takes the game back', async () => {
    await connected();
    act(() => lastSocket().drop(4410, 'Game opened on another device'));
    const sockets = FakeWebSocket.instances.length;

    await userEvent.click(await screen.findByRole('button', { name: 'Play here' }));

    await waitFor(() => expect(FakeWebSocket.instances).toHaveLength(sockets + 1));
    act(() => lastSocket().open());
    act(() => lastSocket().receive({ type: 'authenticated', player: ALICE }));
    stateIs(sampleGame());
    expect(
      screen.queryByText(/This game is open on another device or tab/),
    ).not.toBeInTheDocument();
  });
});
