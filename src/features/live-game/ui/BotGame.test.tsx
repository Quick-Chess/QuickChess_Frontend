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
    if (request.path === '/me/games') return { status: 200, body: [] };
    if (request.path === '/bots') return { status: 200, body: CATALOG };
    if (request.path.endsWith('/join')) {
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
  await screen.findByRole('heading', { name: /Game/ });
  await waitFor(() => expect(FakeWebSocket.instances).not.toHaveLength(0));
  const socket = lastSocket();
  act(() => socket.open());
  act(() => socket.receive({ type: 'authenticated', player: ALICE }));
  act(() => socket.receive({ type: 'game_state', game, yourColor }));
  return { socket, requests };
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

describe('a draw offer to the computer', () => {
  const opened = { moves: [E4, E5], turn: 'white' as const };

  it('offered → "Stockfish is considering…"; accepted → the result', async () => {
    const { socket } = await openGame(botGame(opened));
    const user = userEvent.setup();

    await user.click(screen.getByRole('button', { name: 'Offer draw' }));
    expect(socket.sent.at(-1)).toEqual({ type: 'offer_draw' });
    stateIs(botGame({ ...opened, drawOffer: 'white' }));
    expect(screen.getByText('Stockfish is considering…')).toBeInTheDocument();

    stateIs(
      botGame({
        ...opened,
        status: 'finished',
        result: { winner: null, reason: 'draw_agreed' },
      }),
    );
    const panel = screen.getByRole('alertdialog', { name: 'Game over' });
    expect(within(panel).getByText('Draw')).toBeInTheDocument();
  });

  it('declined → said, and Offer draw waits 5 moves (the server would decline at once)', async () => {
    await openGame(botGame(opened));
    const user = userEvent.setup();
    await user.click(screen.getByRole('button', { name: 'Offer draw' }));
    stateIs(botGame({ ...opened, drawOffer: 'white' }));

    stateIs(botGame({ ...opened, drawOffer: null }));
    expect(screen.getByText('Stockfish declined the draw.')).toBeInTheDocument();
    const offer = screen.getByRole('button', { name: 'Offer draw' });
    expect(offer).toBeDisabled();
    expect(offer).toHaveAttribute(
      'title',
      'Stockfish declined your last offer. You can offer again in 5 moves.',
    );

    // 4 moves later (8 plies): still waiting, 1 move to go.
    const later = [E4, E5, NF3, NC6, NF3, NC6, NF3, NC6, NF3, NC6];
    stateIs(botGame({ moves: later }));
    expect(screen.queryByText('Stockfish declined the draw.')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Offer draw' })).toHaveAttribute(
      'title',
      'Stockfish declined your last offer. You can offer again in 1 move.',
    );
    // 5 moves after the decline: allowed again.
    stateIs(botGame({ moves: [...later, NF3, NC6] }));
    expect(screen.getByRole('button', { name: 'Offer draw' })).toBeEnabled();
  });
});

describe('takeback', () => {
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
    ['a win', { winner: 'white', reason: 'resignation' }, 'You won'],
    ['a loss', { winner: 'black', reason: 'checkmate' }, 'You lost'],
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
      'Played with 2 takebacks: not counted in your record.',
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
    expect(
      await screen.findByRole('heading', { name: /Game Next2345/ }, { timeout: 5_000 }),
    ).toBeInTheDocument();
    expect(requests.filter((r) => r.path === '/games/bot').map((r) => r.body)).toEqual([
      { level: 5, color: 'random', timeControl: { initialMs: 600_000, incrementMs: 0 } },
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
    await screen.findByRole('heading', { name: /Game Next2345/ }, { timeout: 5_000 });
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
