/**
 * A game against the computer (#60) on the game page. The test plays the server's part through
 * the fake WebSocket, as GamePage.test.tsx does: the computer's moves and answers arrive as
 * `game_state` messages.
 */
import { act, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { BotView, GameView, PlayedMove } from '../../../entities/game/index.ts';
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
import { BOT_SETTINGS_KEY } from '../../bot/model/settings.ts';

const BOT_BLACK: BotView = { color: 'black', name: 'Stockfish · Level 5', level: 5, elo: 1650 };
const BOT_WHITE: BotView = { ...BOT_BLACK, color: 'white' };
const CATALOG = {
  enabled: true,
  engine: { name: 'Stockfish 17' },
  levels: [
    { level: 1, name: 'Beginner', approxElo: 800, description: 'a' },
    { level: 5, name: 'Club', approxElo: 1650, description: 'b' },
  ],
  custom: null,
  timeControls: [{ initialMs: 600_000, incrementMs: 0 }],
  hintsPerGame: 3,
};

const E4: PlayedMove = { color: 'white', from: 'e2', to: 'e4', san: 'e4', clockMsLeft: 600_000 };
const E5: PlayedMove = { color: 'black', from: 'e7', to: 'e5', san: 'e5', clockMsLeft: 600_000 };
const NF3: PlayedMove = { color: 'white', from: 'g1', to: 'f3', san: 'Nf3', clockMsLeft: 600_000 };
const NC6: PlayedMove = { color: 'black', from: 'b8', to: 'c6', san: 'Nc6', clockMsLeft: 600_000 };

/** alice (White) against the computer (Black), active; override any field. */
const botGame = (overrides: Partial<GameView> = {}): GameView =>
  sampleGame({
    black: { name: 'Stockfish · Level 5' },
    bot: BOT_BLACK,
    firstMoveMsLeft: null,
    ...overrides,
  });

function backend(
  game: GameView,
  yourColor: 'white' | 'black',
  extra: (request: SentRequest) => FakeResponse | undefined = () => undefined,
) {
  return fakeBackend((request) => {
    const answer = extra(request);
    if (answer) return answer;
    if (request.path === '/me') return { status: 200, body: { user: ALICE_USER } };
    if (request.path === '/me/game') return { status: 200, body: null };
    if (request.path === '/bots') return { status: 200, body: CATALOG };
    if (/^\/games\/\w+$/.test(request.path)) {
      return { status: 200, body: { ...game, gameId: request.path.split('/')[2], yourColor } };
    }
    return undefined;
  });
}

async function openGame(
  game: GameView = botGame(),
  yourColor: 'white' | 'black' = 'white',
  extra?: (request: SentRequest) => FakeResponse | undefined,
) {
  const requests = backend(game, yourColor, extra);
  renderApp(`/game/${game.gameId}`);
  await waitFor(() => expect(FakeWebSocket.instances).not.toHaveLength(0));
  const socket = lastSocket();
  act(() => socket.open());
  act(() => socket.receive({ type: 'authenticated', player: ALICE }));
  act(() => socket.receive({ type: 'game_state', game, yourColor }));
  return { socket, requests };
}

/** The new game's page: the server accepts its connection (#141: no board before), its heading. */
async function acceptSocketOf(gameId: string) {
  await waitFor(() => expect(lastSocket().url).toContain(gameId), { timeout: 5_000 });
  act(() => lastSocket().open());
  act(() => lastSocket().receive({ type: 'authenticated', player: ALICE }));
  return screen.findByRole('heading', { name: new RegExp(`Game ${gameId}`) });
}

function stateIs(game: GameView, yourColor: 'white' | 'black' = 'white') {
  act(() => lastSocket().receive({ type: 'game_state', game, yourColor }));
}

const square = (name: string) => document.querySelector<HTMLElement>(`[data-square="${name}"]`)!;
const thinking = () => screen.queryByText(/Stockfish is thinking/);

beforeEach(() => {
  useFakeWebSocket();
  localStorage.clear();
});
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe('the opponent is the computer', () => {
  it('its bar: a computer icon, its name and ≈Elo; no presence, link or disconnect countdown', async () => {
    const { socket } = await openGame();
    act(() => socket.receive({ type: 'opponent_presence', connected: false }));
    // Even if the server sent a countdown for the computer's side, none is shown.
    stateIs(botGame({ disconnectMsLeft: { white: null, black: 30_000 } }));

    expect(screen.getByRole('img', { name: 'Computer' })).toBeInTheDocument();
    expect(screen.getByText('Stockfish · Level 5')).toBeInTheDocument();
    expect(screen.getByText('≈1650')).toBeInTheDocument();
    expect(screen.queryByTitle('Disconnected')).not.toBeInTheDocument();
    expect(screen.queryByTitle('Connected')).not.toBeInTheDocument();
    expect(screen.queryByText(/disconnected\. Waiting for them/)).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Copy link/ })).not.toBeInTheDocument();
  });

  it('full strength shows as such', async () => {
    await openGame(botGame({ bot: { ...BOT_BLACK, level: 8, elo: null } }));
    expect(screen.getByText('full strength')).toBeInTheDocument();
  });
});

describe('the computer thinks and moves', () => {
  it('as White it moves first: thinking, your board locked; then its move and your turn', async () => {
    const { socket } = await openGame(
      botGame({ white: { name: 'Stockfish · Level 5' }, black: ALICE, bot: BOT_WHITE }),
      'black',
    );
    const user = userEvent.setup();

    expect(thinking()).toBeVisible();
    expect(thinking()?.closest('[aria-live="polite"]')).not.toBeNull();
    await user.click(square('e7'));
    await user.click(square('e5'));
    expect(socket.sentTypes()).not.toContain('move');

    stateIs(
      botGame({
        white: { name: 'Stockfish · Level 5' },
        black: ALICE,
        bot: BOT_WHITE,
        moves: [E4],
        turn: 'black',
      }),
      'black',
    );
    expect(thinking()).not.toBeInTheDocument();
    expect(screen.getByText('Your move.')).toBeInTheDocument();
  });

  it('your move → thinking at once (before the server answers); its reply → your turn again', async () => {
    const { socket } = await openGame();
    const user = userEvent.setup();
    expect(thinking()).not.toBeInTheDocument();

    await user.click(square('e2'));
    await user.click(square('e4'));
    expect(socket.sent.at(-1)).toEqual({ type: 'move', from: 'e2', to: 'e4' });
    expect(thinking()).toBeInTheDocument();

    stateIs(botGame({ moves: [E4], turn: 'black' }));
    expect(thinking()).toBeInTheDocument();
    stateIs(botGame({ moves: [E4, E5], turn: 'white' }));
    expect(thinking()).not.toBeInTheDocument();
    expect(screen.getByText('Your move.')).toBeInTheDocument();
  });
});

// No draw offers against the computer (#171; the server refuses them, backend #185).
describe('no draw offers against the computer', () => {
  const actions = () => screen.getByRole('toolbar', { name: 'Game actions' });

  it.each([
    ['before the first move', { moves: [] }],
    ['after moves, on your turn', { moves: [E4, E5], turn: 'white' as const }],
    ['while the computer thinks', { moves: [E4], turn: 'black' as const }],
  ])('%s: no Offer draw, Resign is there', async (_case, state) => {
    await openGame(botGame(state));
    expect(within(actions()).queryByRole('button', { name: 'Offer draw' })).not.toBeInTheDocument();
    expect(within(actions()).getByRole('button', { name: /Resign/ })).toBeInTheDocument();
    expect(screen.queryByText(/offers a draw|offered a draw|declined/)).not.toBeInTheDocument();
  });

  it('as Black too', async () => {
    // The computer plays White here: it has moved, it is your turn.
    const asBlack = botGame({
      white: { name: 'Stockfish · Level 5' },
      black: { name: 'alice' },
      bot: { ...BOT_BLACK, color: 'white' },
      moves: [E4],
      turn: 'black',
    });
    await openGame(asBlack, 'black');
    expect(await screen.findByRole('button', { name: /Resign/ })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Offer draw' })).not.toBeInTheDocument();
  });

  it('an old tab that sends one gets the reason, and the game goes on', async () => {
    const { socket } = await openGame(botGame({ moves: [E4, E5] }));
    act(() =>
      socket.receive({ type: 'error', code: 'NO_DRAW_IN_BOT_GAME', message: 'server text' }),
    );
    expect(screen.getByText('Draw offers are only for games between people.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Resign/ })).toBeInTheDocument();
  });

  it.each([
    ['stalemate', 'Stalemate'],
    ['threefold_repetition', 'three times'],
  ] as const)('an automatic draw (%s) still ends the game as a draw', async (reason, words) => {
    await openGame(botGame({ moves: [E4, E5] }));
    stateIs(botGame({ moves: [E4, E5], status: 'finished', result: { winner: null, reason } }));
    const panel = screen.getByRole('alertdialog', { name: 'Game over' });
    expect(within(panel).getByText('Draw')).toBeInTheDocument();
    expect(within(panel).getByText(new RegExp(words, 'i'))).toBeInTheDocument();
  });
});

describe('takeback', () => {
  // #173: the move you played was kept as "pending" by the move count, so a takeback back to
  // that count brought it back: on the board, with "… is thinking…", and the board locked.
  // (jsdom draws no pieces: what is checked is what the player can do and read.)
  const moveSent = (from: string, to: string) => ({ type: 'move', from, to });

  it('on your turn, back to the start: your move, no thinking, and you can move again (#173)', async () => {
    const { socket } = await openGame();
    const user = userEvent.setup();
    await user.click(square('e2'));
    await user.click(square('e4'));
    stateIs(botGame({ moves: [E4, E5], turn: 'white' }));

    stateIs(botGame({ moves: [], turn: 'white', takebacks: 1 }));

    expect(thinking()).not.toBeInTheDocument();
    expect(screen.getByText('Your move.')).toBeInTheDocument();
    await user.click(square('d2'));
    await user.click(square('d4'));
    expect(socket.sent.at(-1)).toEqual(moveSent('d2', 'd4'));
  });

  it('while the computer thinks (1 ply back): your move is gone, your turn again (#173)', async () => {
    const { socket } = await openGame();
    const user = userEvent.setup();
    await user.click(square('e2'));
    await user.click(square('e4'));
    stateIs(botGame({ moves: [E4], turn: 'black' }));

    stateIs(botGame({ moves: [], turn: 'white', takebacks: 1 }));

    expect(thinking()).not.toBeInTheDocument();
    expect(screen.getByText('Your move.')).toBeInTheDocument();
    await user.click(square('e2'));
    await user.click(square('e4'));
    expect(socket.sent.filter((m) => m.type === 'move')).toEqual([
      moveSent('e2', 'e4'),
      moveSent('e2', 'e4'),
    ]);
  });

  it('a move after the takeback is shown at once again (thinking straight away)', async () => {
    await openGame(botGame({ moves: [], turn: 'white', takebacks: 1 }));
    const user = userEvent.setup();
    await user.click(square('d2'));
    await user.click(square('d4'));
    expect(thinking()).toBeInTheDocument();
  });

  it('nothing of yours to take back → disabled; then it sends, and counts the takebacks', async () => {
    const { socket } = await openGame();
    const user = userEvent.setup();
    expect(screen.getByRole('button', { name: /Take back/ })).toBeDisabled();

    stateIs(botGame({ moves: [E4, E5] }));
    await user.click(screen.getByRole('button', { name: /Take back/ }));
    expect(socket.sent.at(-1)).toEqual({ type: 'takeback' });
    // One request per click until the server answers.
    expect(screen.getByRole('button', { name: /Take back/ })).toBeDisabled();

    stateIs(botGame({ moves: [], takebacks: 1 }));
    expect(screen.getByText('Takebacks: 1')).toBeInTheDocument();
  });

  it('while the computer is thinking it is allowed', async () => {
    const { socket } = await openGame(botGame({ moves: [E4], turn: 'black' }));
    const user = userEvent.setup();
    expect(thinking()).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /Take back/ }));
    expect(socket.sent.at(-1)).toEqual({ type: 'takeback' });
  });

  it('Backspace on the board takes back', async () => {
    const { socket } = await openGame(botGame({ moves: [E4, E5] }));
    const user = userEvent.setup();

    screen.getByRole('group', { name: 'Board' }).focus();
    await user.keyboard('{Backspace}');
    expect(socket.sent.at(-1)).toEqual({ type: 'takeback' });
  });

  it('TAKEBACK_NOT_AVAILABLE → the reason', async () => {
    const { socket } = await openGame(botGame({ moves: [E4, E5] }));
    const user = userEvent.setup();
    await user.click(screen.getByRole('button', { name: /Take back/ }));

    act(() =>
      socket.receive({ type: 'error', code: 'TAKEBACK_NOT_AVAILABLE', message: 'server text' }),
    );
    expect(screen.getByText('There is no move of yours to take back.')).toBeInTheDocument();
  });
});

describe('away from a game against the computer', () => {
  it('the warning says 5 minutes; coming back explains the rule', async () => {
    const { socket } = await openGame(botGame({ moves: [E4, E5] }));

    act(() => socket.drop());
    expect(screen.getByRole('alert')).toHaveTextContent(
      "Connection lost. Reconnecting… If you're not back within 5 minutes, you lose.",
    );

    // Reconnected (the client retries after 1 s).
    await waitFor(() => expect(FakeWebSocket.instances).toHaveLength(2), { timeout: 2_000 });
    const back = lastSocket();
    act(() => back.open());
    act(() => back.receive({ type: 'authenticated', player: ALICE }));
    stateIs(botGame({ moves: [E4, E5] }));

    expect(
      screen.getByText(/ends if you're away for 5 minutes, and your clock keeps running/),
    ).toBeInTheDocument();
    // Gone after the next move.
    stateIs(botGame({ moves: [E4, E5, NF3], turn: 'black' }));
    expect(screen.queryByText(/ends if you're away for 5 minutes/)).not.toBeInTheDocument();
  });

  it('leaving asks first, with the 5-minute rule', async () => {
    await openGame(botGame({ moves: [E4, E5] }));
    const user = userEvent.setup();

    await user.click(screen.getByRole('link', { name: 'Past games' }));
    expect(screen.getByRole('alertdialog', { name: 'Leave the game?' })).toHaveTextContent(
      "If you're not back within 5 minutes, you lose.",
    );
  });
});

// Play again creates a game, then opens it (a lazy route): slow under a full parallel run.
describe('the result panel', () => {
  const finished = (result: GameView['result'], overrides: Partial<GameView> = {}) =>
    botGame({ moves: [E4, E5], status: 'finished', result, ...overrides });

  it.each([
    // A game from before characters (#127): the engine's name.
    ['a win', { winner: 'white', reason: 'resignation' }, 'You beat Stockfish!'],
    ['a loss', { winner: 'black', reason: 'checkmate' }, 'Stockfish wins'],
    ['a draw', { winner: null, reason: 'stalemate' }, 'Draw'],
  ] as const)(
    '%s: Play again, Change settings, Review; no rematch',
    async (_case, result, text) => {
      await openGame(finished(result));

      const panel = screen.getByRole('alertdialog', { name: 'Game over' });
      expect(within(panel).getByText(text)).toBeInTheDocument();
      expect(within(panel).getByRole('button', { name: /Play again/ })).toBeInTheDocument();
      expect(within(panel).getByRole('link', { name: 'Change settings' })).toBeInTheDocument();
      expect(within(panel).getByRole('button', { name: 'Review' })).toBeInTheDocument();
      // #130: the analysis of this game on the device.
      expect(within(panel).getByRole('link', { name: 'Analyse' })).toHaveAttribute(
        'href',
        `/past-games/${botGame().gameId}/analysis`,
      );
      expect(screen.queryByRole('button', { name: /Rematch/ })).not.toBeInTheDocument();
    },
  );

  it('aborted: the computer had a problem, sorry; Play again', async () => {
    await openGame(finished({ winner: null, reason: 'aborted', abortedBecause: 'engine_failure' }));
    const panel = screen.getByRole('alertdialog', { name: 'Game over' });
    expect(panel).toHaveTextContent('Game aborted');
    expect(panel).toHaveTextContent("The computer had a problem, so this game won't count.");
    expect(panel).toHaveTextContent('Sorry!');
    expect(within(panel).getByRole('button', { name: /Play again/ })).toBeInTheDocument();
  });

  it('with takebacks: not counted in your record', async () => {
    await openGame(finished({ winner: 'white', reason: 'checkmate' }, { takebacks: 2 }));
    expect(screen.getByRole('alertdialog')).toHaveTextContent(
      'Assisted game: not counted (played with 2 takebacks).',
    );
  });

  it('Play again sends the same settings (the remembered colour choice too) → the new game', async () => {
    localStorage.setItem(
      BOT_SETTINGS_KEY,
      JSON.stringify({ strength: { kind: 'level', level: 5 }, color: 'random' }),
    );
    const next = { ...botGame({ gameId: 'Next2345' }), yourColor: 'white' };
    const { requests } = await openGame(
      finished({ winner: 'black', reason: 'checkmate' }),
      'white',
      (r) => (r.path === '/games/bot' ? { status: 201, body: next } : undefined),
    );
    const user = userEvent.setup();

    await user.click(screen.getByRole('button', { name: /Play again/ }));
    expect(await acceptSocketOf('Next2345')).toBeInTheDocument();
    expect(requests.filter((r) => r.path === '/games/bot').map((r) => r.body)).toEqual([
      {
        level: 5,
        color: 'random',
        timeControl: { initialMs: 600_000, incrementMs: 0 },
        visibility: 'private',
      },
    ]);
  });

  it('nothing remembered → Play again uses this game: its level and your colour', async () => {
    // You played White, so the new game is White again (the computer Black).
    const next = { ...botGame({ gameId: 'Next2345' }), yourColor: 'white' };
    const { requests } = await openGame(
      finished({ winner: 'black', reason: 'checkmate' }, { white: ALICE }),
      'white',
      (r) => (r.path === '/games/bot' ? { status: 201, body: next } : undefined),
    );
    const user = userEvent.setup();

    await user.click(screen.getByRole('button', { name: /Play again/ }));
    await acceptSocketOf('Next2345');
    expect(requests.find((r) => r.path === '/games/bot')?.body).toMatchObject({
      level: 5,
      color: 'white',
    });
  });

  it('Play again when the computer is busy → the countdown, as in the setup', async () => {
    await openGame(finished({ winner: 'white', reason: 'resignation' }), 'white', (r) =>
      r.path === '/games/bot'
        ? { status: 503, body: errorBody('BOT_BUSY', 'Busy'), headers: { 'Retry-After': '20' } }
        : undefined,
    );
    const user = userEvent.setup();

    await user.click(screen.getByRole('button', { name: /Play again/ }));
    expect(
      await screen.findByText(/busy with other games\. Try again in 20 s/),
    ).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Play again/ })).toBeDisabled();
  });

  it('Change settings → the setup, filled in with this game', async () => {
    await openGame(finished({ winner: 'white', reason: 'resignation' }));
    const user = userEvent.setup();

    await user.click(screen.getByRole('link', { name: 'Change settings' }));
    expect(await screen.findByRole('radio', { name: /^Club/ })).toBeChecked();
    expect(screen.getByRole('radio', { name: 'White' })).toBeChecked();
  });

  it('Review → the board and the move strip, with Play again beside it', async () => {
    await openGame(finished({ winner: 'white', reason: 'resignation' }));
    const user = userEvent.setup();

    await user.click(screen.getByRole('button', { name: 'Review' }));
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Play again/ })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Rematch/ })).not.toBeInTheDocument();
  });
});

describe('hints (#128)', () => {
  /** alice (White) to move against the computer, with hints from the server. */
  const hintGame = (overrides: Partial<GameView> = {}) =>
    botGame({ hintsUsed: 0, hintsLeft: 3, ...overrides });
  const hintButton = () => screen.getByRole('button', { name: /^Hint/ });
  const hintStatus = () => hintButton().parentElement!.querySelector('[role="status"]')!;
  const board = () => screen.getByTestId('board');
  /** The server's answer to a hint request: the game_state that counts it, then the hint. */
  function serverGivesHint(socket: FakeWebSocket, game: GameView, from = 'g1', to = 'f3') {
    const left = (game.hintsLeft ?? 3) - 1;
    const counted = { ...game, hintsUsed: game.hintsUsed + 1, hintsLeft: left, assisted: true };
    act(() => socket.receive({ type: 'game_state', game: counted, yourColor: 'white' }));
    act(() => socket.receive({ type: 'hint', from, to, hintsLeft: left }));
    return counted;
  }

  it('the first time asks; Use hint sends one request, then the arrow, the words and Assisted', async () => {
    const { socket } = await openGame(hintGame());
    const user = userEvent.setup();
    expect(hintButton()).toHaveTextContent('Hint (3 left)');
    expect(screen.queryByText('Assisted')).not.toBeInTheDocument();

    await user.click(hintButton());
    const dialog = screen.getByRole('alertdialog', { name: 'Use a hint?' });
    expect(dialog).toHaveTextContent(
      "Using a hint means this game won't count toward your record.",
    );
    expect(socket.sent.some((m) => m.type === 'request_hint')).toBe(false);
    await user.click(within(dialog).getByRole('button', { name: 'Use hint' }));

    expect(socket.sent.at(-1)).toEqual({ type: 'request_hint' });
    // Waiting: a spinner, and no second request.
    expect(hintButton()).toBeDisabled();
    expect(hintButton()).toHaveAttribute('aria-busy', 'true');

    serverGivesHint(socket, hintGame());
    expect(board()).toHaveAttribute('data-hint', 'g1-f3');
    // Outlined (the board puts square styles on the square's inner box).
    expect(square('g1').querySelector('div')!.style.boxShadow).toContain('inset');
    expect(square('f3').querySelector('div')!.style.boxShadow).toContain('inset');
    expect(hintStatus()).toHaveTextContent('Hint: knight from g1 to f3');
    expect(hintButton()).toHaveTextContent('Hint (2 left)');
    // One hint per position: asking again would give the same move.
    expect(hintButton()).toBeDisabled();
    expect(screen.getByText('Assisted')).toBeInTheDocument();
    expect(socket.sent.filter((m) => m.type === 'request_hint')).toHaveLength(1);
  });

  it('by keyboard: Enter on Hint, the question opens on Cancel, Tab to Use hint, Enter', async () => {
    const { socket } = await openGame(hintGame());
    const user = userEvent.setup();
    hintButton().focus();
    await user.keyboard('{Enter}');
    expect(screen.getByRole('button', { name: 'Cancel' })).toHaveFocus();
    await user.tab();
    expect(screen.getByRole('button', { name: 'Use hint' })).toHaveFocus();
    await user.keyboard('{Enter}');
    expect(socket.sent.at(-1)).toEqual({ type: 'request_hint' });
  });

  it('the count goes 3 → 0, then the button stays disabled', async () => {
    localStorage.setItem('quickchess.hintNoConfirm', '1');
    const { socket } = await openGame(hintGame());
    const user = userEvent.setup();
    let game = hintGame();
    for (const [left, moves] of [
      [2, [E4, E5]],
      [1, [E4, E5, NF3, NC6]],
      [0, [E4, E5, NF3, NC6, E4, E5]],
    ] as const) {
      await user.click(hintButton());
      game = serverGivesHint(socket, game);
      expect(hintButton()).toHaveTextContent(`Hint (${left} left)`);
      // You move and the computer answers: a new position.
      game = { ...game, moves: [...moves] };
      stateIs(game);
    }
    expect(hintButton()).toBeDisabled();
    expect(socket.sent.filter((m) => m.type === 'request_hint')).toHaveLength(3);
  });

  it("disabled on the computer's move; no button after the game or with an older server", async () => {
    await openGame(hintGame({ moves: [E4], turn: 'black' }));
    expect(hintButton()).toBeDisabled();

    stateIs(hintGame({ status: 'finished', result: { winner: 'black', reason: 'resignation' } }));
    expect(screen.queryByRole('button', { name: /^Hint/ })).not.toBeInTheDocument();
  });

  it('an older server (no hintsLeft): no hint button', async () => {
    await openGame(botGame());
    expect(screen.getByRole('button', { name: /Take back/ })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /^Hint/ })).not.toBeInTheDocument();
  });

  it('Cancel sends nothing; "Don\'t ask again" is remembered on this device', async () => {
    const { socket } = await openGame(hintGame());
    const user = userEvent.setup();
    await user.click(hintButton());
    await user.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
    expect(socket.sent.some((m) => m.type === 'request_hint')).toBe(false);

    await user.click(hintButton());
    await user.click(screen.getByRole('checkbox', { name: "Don't ask again" }));
    await user.click(screen.getByRole('button', { name: 'Use hint' }));
    expect(socket.sent.at(-1)).toEqual({ type: 'request_hint' });
    expect(localStorage.getItem('quickchess.hintNoConfirm')).toBe('1');

    // The next time: no question.
    act(() =>
      socket.receive({ type: 'error', code: 'HINT_NOT_AVAILABLE', message: 'x', details: {} }),
    );
    await user.click(hintButton());
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
    expect(socket.sent.filter((m) => m.type === 'request_hint')).toHaveLength(2);
  });

  it('an assisted game (a takeback was used) asks nothing', async () => {
    const { socket } = await openGame(hintGame({ assisted: true, takebacks: 1 }));
    const user = userEvent.setup();
    expect(screen.getByText('Assisted')).toBeInTheDocument();
    await user.click(hintButton());
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
    expect(socket.sent.at(-1)).toEqual({ type: 'request_hint' });
  });

  it('the arrow goes when you move (before the server confirms)', async () => {
    const { socket } = await openGame(hintGame({ assisted: true }));
    const user = userEvent.setup();
    await user.click(hintButton());
    serverGivesHint(socket, hintGame({ assisted: true }));
    expect(board()).toHaveAttribute('data-hint', 'g1-f3');

    await user.click(square('e2'));
    await user.click(square('e4'));
    expect(socket.sent.at(-1)).toEqual({ type: 'move', from: 'e2', to: 'e4' });
    expect(board()).not.toHaveAttribute('data-hint');
    expect(hintStatus()).toHaveTextContent('');
  });

  it('the arrow goes after a takeback, and a hint for an older position is never shown', async () => {
    const game = hintGame({ assisted: true, moves: [E4, E5] });
    const { socket } = await openGame(game);
    const user = userEvent.setup();
    await user.click(hintButton());
    const counted = serverGivesHint(socket, game, 'g1', 'f3');
    expect(board()).toHaveAttribute('data-hint', 'g1-f3');

    // Took back, then played the same number of moves again: a different position.
    stateIs({ ...counted, moves: [], takebacks: 1 });
    expect(board()).not.toHaveAttribute('data-hint');
    stateIs({ ...counted, moves: [NF3, NC6], takebacks: 1 });
    expect(board()).not.toHaveAttribute('data-hint');
  });

  it('HINT_LIMIT_REACHED: the reason next to the button, no Try again', async () => {
    const { socket } = await openGame(hintGame({ assisted: true, hintsLeft: 1 }));
    const user = userEvent.setup();
    await user.click(hintButton());
    act(() => socket.receive({ type: 'error', code: 'HINT_LIMIT_REACHED', message: 'x' }));
    expect(hintStatus()).toHaveTextContent("You've used all your hints in this game.");
    expect(screen.queryByRole('button', { name: 'Try again' })).not.toBeInTheDocument();
    // Not in the general error box.
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('a retryable HINT_NOT_AVAILABLE: the reason and Try again; the count stays', async () => {
    const { socket } = await openGame(hintGame({ assisted: true }));
    const user = userEvent.setup();
    await user.click(hintButton());
    act(() =>
      socket.receive({
        type: 'error',
        code: 'HINT_NOT_AVAILABLE',
        message: 'The computer is busy: try the hint again',
        details: { retryable: true },
      }),
    );
    expect(hintStatus()).toHaveTextContent('The computer is busy: try the hint again');
    expect(hintButton()).toHaveTextContent('Hint (3 left)');
    expect(hintButton()).toBeEnabled();

    await user.click(screen.getByRole('button', { name: 'Try again' }));
    expect(socket.sent.filter((m) => m.type === 'request_hint')).toHaveLength(2);
  });

  it("HINT_NOT_AVAILABLE that won't work soon: the reason only", async () => {
    const { socket } = await openGame(hintGame({ assisted: true }));
    const user = userEvent.setup();
    await user.click(hintButton());
    act(() =>
      socket.receive({
        type: 'error',
        code: 'HINT_NOT_AVAILABLE',
        message: 'Hints are not available right now',
        details: { retryable: false },
      }),
    );
    expect(hintStatus()).toHaveTextContent('Hints are not available right now');
    expect(screen.queryByRole('button', { name: 'Try again' })).not.toBeInTheDocument();
  });

  it('a lost connection ends the wait (the answer will not come)', async () => {
    const { socket } = await openGame(hintGame({ assisted: true }));
    const user = userEvent.setup();
    await user.click(hintButton());
    expect(hintButton()).toHaveAttribute('aria-busy', 'true');
    act(() => socket.drop(1006));
    expect(hintButton()).not.toHaveAttribute('aria-busy');
  });

  it('the result panel says an assisted game is not counted, with the hints', async () => {
    await openGame(
      hintGame({
        moves: [E4, E5],
        status: 'finished',
        result: { winner: 'white', reason: 'checkmate' },
        assisted: true,
        takebacks: 1,
        hintsUsed: 2,
        hintsLeft: 1,
      }),
    );
    expect(screen.getByRole('alertdialog')).toHaveTextContent(
      'Assisted game: not counted (played with 1 takeback and 2 hints).',
    );
  });
});

describe('a character (#127)', () => {
  const VERA: BotView = { ...BOT_BLACK, name: 'Vera · Level 5', characterId: 'vera' };
  const veraGame = (overrides: Partial<GameView> = {}) =>
    botGame({ black: { name: 'Vera · Level 5' }, bot: VERA, ...overrides });

  it("the opponent bar shows the character's face and name; a soft pulse while it thinks", async () => {
    await openGame(
      veraGame({ moves: [E4], turn: 'black', clock: { ...botGame().clock, running: 'black' } }),
    );
    const face = screen.getByRole('img', { name: 'Computer' });
    expect(face).toHaveAttribute('data-avatar', 'vera');
    expect(screen.getByText('Vera · Level 5')).toBeInTheDocument();
    expect(face.parentElement).toHaveAttribute('data-thinking', 'true');
    expect(screen.getByText(/Vera is thinking…/)).toBeInTheDocument();
  });

  it.each([
    ['you win', { winner: 'white', reason: 'resignation' }, 'You beat Vera!', 'character-loses'],
    ['Vera wins', { winner: 'black', reason: 'checkmate' }, 'Vera wins', 'character-wins'],
  ] as const)('%s: the headline names Vera, with her face', async (_case, result, text, motion) => {
    await openGame(veraGame({ moves: [E4, E5], status: 'finished', result }));
    const panel = screen.getByRole('alertdialog', { name: 'Game over' });
    expect(within(panel).getByText(text)).toBeInTheDocument();
    const face = panel.querySelector('[data-avatar="vera"]');
    // The animation only under motion-safe: reduced motion gets none.
    expect(face?.getAttribute('class')).toContain(`motion-safe:animate-[${motion}`);
    expect(face?.getAttribute('class')).not.toMatch(/(^|\s)animate-/);
  });

  it('Play again starts Vera again, by her character id', async () => {
    const next = { ...veraGame({ gameId: 'Next2345' }), yourColor: 'white' };
    const { requests } = await openGame(
      veraGame({
        moves: [E4, E5],
        status: 'finished',
        result: { winner: 'black', reason: 'checkmate' },
        white: ALICE,
      }),
      'white',
      (r) => (r.path === '/games/bot' ? { status: 201, body: next } : undefined),
    );
    const user = userEvent.setup();

    await user.click(screen.getByRole('button', { name: /Play again/ }));
    await acceptSocketOf('Next2345');
    expect(requests.find((r) => r.path === '/games/bot')?.body).toEqual({
      characterId: 'vera',
      color: 'white',
      timeControl: { initialMs: 600_000, incrementMs: 0 },
      visibility: 'private',
    });
  });
});

// ── The Android app (#131): back from away, a game that ended meanwhile, leaving, haptics ──

describe('coming back to a game against the computer (#131)', () => {
  /** Drop the connection, then reconnect (the client retries after 1 s) with `game`. */
  async function awayAndBack(socket: FakeWebSocket, game: GameView) {
    act(() => socket.drop());
    await waitFor(() => expect(FakeWebSocket.instances).toHaveLength(2), { timeout: 2_000 });
    const back = lastSocket();
    act(() => back.open());
    act(() => back.receive({ type: 'authenticated', player: ALICE }));
    stateIs(game);
    return back;
  }
  const notice = () => screen.queryByText(/^Welcome back\./);

  it('the computer moved meanwhile: the note says which move, until your next move', async () => {
    // alice (White) played Nf3 and left while the computer was thinking.
    const { socket } = await openGame(botGame({ moves: [E4, E5, NF3], turn: 'black' }));
    await awayAndBack(socket, botGame({ moves: [E4, E5, NF3, NC6] }));

    expect(notice()).toHaveTextContent(
      "Welcome back. Stockfish played Nc6 while you were away. A game against the computer ends if you're away for 5 minutes",
    );
    stateIs(botGame({ moves: [E4, E5, NF3, NC6, E4], turn: 'black' })); // your move
    expect(notice()).not.toBeInTheDocument();
  });

  it('the computer moves only after you are back: no "played … while you were away"', async () => {
    const { socket } = await openGame(botGame({ moves: [E4, E5, NF3], turn: 'black' }));
    await awayAndBack(socket, botGame({ moves: [E4, E5, NF3], turn: 'black' }));
    expect(notice()).toBeInTheDocument();

    stateIs(botGame({ moves: [E4, E5, NF3, NC6] })); // the computer answers now
    expect(notice()).toBeInTheDocument();
    expect(notice()).not.toHaveTextContent(/while you were away\. A game/);
    expect(notice()).not.toHaveTextContent('played');
  });

  it('a takeback after coming back ends the note', async () => {
    const { socket } = await openGame(botGame({ moves: [E4, E5] }));
    await awayAndBack(socket, botGame({ moves: [E4, E5] }));
    expect(notice()).toBeInTheDocument();

    stateIs(botGame({ moves: [], takebacks: 1 }));
    expect(notice()).not.toBeInTheDocument();
  });

  it('a game between people: no note (its own away rule, 1 minute)', async () => {
    const human = sampleGame({ moves: [E4, E5], firstMoveMsLeft: null });
    const { socket } = await openGame(human);
    await awayAndBack(socket, human);
    expect(notice()).not.toBeInTheDocument();
  });

  it('the game ended while you were away: Past games, saying so', async () => {
    const game = botGame({ moves: [E4, E5] });
    const ended = {
      gameId: game.gameId,
      hintPlies: [],
      bot: BOT_BLACK,
      takebacks: 0,
      assisted: false,
      hintsUsed: 0,
      white: { name: 'alice' },
      black: { name: 'Stockfish · Level 5' },
      yourColor: 'white',
      result: { winner: 'black', reason: 'disconnected' },
      outcome: 'loss',
      timeControl: { initialMs: 600_000, incrementMs: 0 },
      finalClock: { whiteMs: 300_000, blackMs: 590_000 },
      finalFen: 'rnbqkbnr/pppp1ppp/8/4p3/4P3/8/PPPP1PPP/RNBQKBNR w KQkq - 0 2',
      movesPlayed: 2,
      moves: [E4, E5],
      rematchOf: null,
      createdAt: '2026-12-01T09:50:00.000Z',
      startedAt: '2026-12-01T09:51:00.000Z',
      endedAt: '2026-12-01T10:00:00.000Z',
    };
    const { socket } = await openGame(game, 'white', (request) =>
      request.path === `/me/past-games/${game.gameId}` ? { status: 200, body: ended } : undefined,
    );

    act(() => socket.drop());
    await waitFor(() => expect(FakeWebSocket.instances).toHaveLength(2), { timeout: 2_000 });
    act(() => lastSocket().drop(4404, 'Game not found')); // it left the server's memory

    expect(
      await screen.findByText('This game ended while you were away. Here is how it finished.'),
    ).toBeInTheDocument();
  });

  it('a game that is simply not live when opened: Past games without that note', async () => {
    const game = botGame();
    backend(game, 'white', (request) => {
      if (/^\/games\/\w+$/.test(request.path)) {
        return { status: 404, body: errorBody('GAME_NOT_FOUND', 'Game not found') };
      }
      if (request.path === `/me/past-games/${game.gameId}`) {
        return { status: 404, body: errorBody('GAME_NOT_FOUND', 'Game not found') };
      }
      return undefined;
    });
    renderApp(`/game/${game.gameId}`);

    expect(await screen.findByText('Game not found. Try refreshing the page.')).toBeInTheDocument();
    expect(screen.queryByText(/ended while you were away/)).not.toBeInTheDocument();
  });
});

describe('leaving and feedback in a game against the computer (#131)', () => {
  it('leaving says the clock keeps running (only against the computer)', async () => {
    await openGame(botGame({ moves: [E4, E5] }));
    const user = userEvent.setup();

    await user.click(screen.getByRole('link', { name: 'Past games' }));
    expect(screen.getByRole('alertdialog', { name: 'Leave the game?' })).toHaveTextContent(
      "If you're not back within 5 minutes, you lose. Your clock keeps running while you are away.",
    );
  });

  it('a game between people: the 1-minute rule, nothing about the clock', async () => {
    await openGame(sampleGame({ moves: [E4, E5], firstMoveMsLeft: null }));
    const user = userEvent.setup();

    await user.click(screen.getByRole('link', { name: 'Past games' }));
    const dialog = screen.getByRole('alertdialog', { name: 'Leave the game?' });
    expect(dialog).toHaveTextContent("If you're not back within 1 minute, you lose.");
    expect(dialog).not.toHaveTextContent('clock');
  });

  it("the computer's move and the end vibrate (light tap, then the result's pattern)", async () => {
    const vibrate = vi.fn(() => true);
    Object.defineProperty(navigator, 'vibrate', { value: vibrate, configurable: true });
    try {
      await openGame(botGame({ moves: [E4], turn: 'black' }));
      vibrate.mockClear();

      stateIs(botGame({ moves: [E4, E5] })); // the computer's reply
      expect(vibrate).toHaveBeenLastCalledWith(15);

      stateIs(
        botGame({
          moves: [E4, E5],
          status: 'finished',
          result: { winner: 'black', reason: 'checkmate' },
        }),
      );
      expect(vibrate).toHaveBeenLastCalledWith([80, 40, 80]); // a loss
    } finally {
      Reflect.deleteProperty(navigator, 'vibrate');
    }
  });
});
