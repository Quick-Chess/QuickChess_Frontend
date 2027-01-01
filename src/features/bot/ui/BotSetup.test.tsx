/**
 * Play vs computer (#59): the lobby card and the setup at /play/computer, on the fake backend.
 */
import { act, fireEvent, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { BotCatalog } from '../../../entities/game/index.ts';
import {
  ALICE_USER,
  errorBody,
  fakeBackend,
  renderApp,
  sampleGame,
  useFakeWebSocket,
  type FakeResponse,
  type SentRequest,
  findGamePage,
} from '../../../test/helpers.tsx';
import { BOT_SETTINGS_KEY } from '../model/settings.ts';

const CATALOG: BotCatalog = {
  enabled: true,
  engine: { name: 'Stockfish 17' },
  // An older server: no characters (the level cards); the characters have their own tests.
  characters: [],
  levels: [
    { level: 1, name: 'Beginner', approxElo: 800, description: 'Learning the moves.' },
    { level: 5, name: 'Club', approxElo: 1650, description: 'A relaxed club-night opponent.' },
    { level: 8, name: 'Maximum', approxElo: null, description: 'Full strength.' },
  ],
  custom: { eloMin: 1300, eloMax: 3200, thinkMsMin: 100, thinkMsMax: 3000, thinkMsDefault: 1000 },
  timeControls: [{ initialMs: 600_000, incrementMs: 0 }],
  hintsPerGame: 3,
};
const BOT = { color: 'black', name: 'Stockfish · Level 5', level: 5, elo: 1650 } as const;
const STARTED = { ...sampleGame({ bot: BOT }), yourColor: 'white' };
const TEN_MINUTES = { initialMs: 600_000, incrementMs: 0 };

/** alice is logged in, bot games are on; `extra` answers the requests a test is about. */
function backend(
  extra: (request: SentRequest) => FakeResponse | undefined = () => undefined,
  options: { catalog?: unknown; currentGame?: unknown } = {},
) {
  return fakeBackend((request) => {
    const answer = extra(request);
    if (answer) return answer;
    if (request.path === '/me') return { status: 200, body: { user: ALICE_USER } };
    if (request.path === '/me/game') return { status: 200, body: options.currentGame ?? null };
    if (request.path === '/bots') return { status: 200, body: options.catalog ?? CATALOG };
    if (request.method === 'POST' && request.path === '/games/bot') {
      return { status: 201, body: STARTED };
    }
    return undefined;
  });
}

const starts = (requests: SentRequest[]) =>
  requests.filter((r) => r.method === 'POST' && r.path === '/games/bot');

beforeEach(() => {
  useFakeWebSocket();
  localStorage.clear();
  vi.spyOn(console, 'error').mockImplementation(() => {});
});
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe('the lobby card', () => {
  it('bot games on → "Play vs computer" leads to the setup', async () => {
    backend();
    const user = userEvent.setup();
    renderApp('/lobby');

    // The lobby asks /me, then /bots: more than the default 1 s under a full parallel run.
    await user.click(
      await screen.findByRole('link', { name: 'Choose a level' }, { timeout: 5_000 }),
    );
    expect(await screen.findByRole('heading', { name: 'Play vs computer' })).toBeInTheDocument();
  });

  it.each([
    ['switched off', { status: 200, body: { ...CATALOG, enabled: false, engine: null } }],
    ['the catalogue fails', { status: 500, body: errorBody('INTERNAL_ERROR', 'x') }],
  ])('%s → no card', async (_case, answer) => {
    backend((r) => (r.path === '/bots' ? answer : undefined));
    renderApp('/lobby');

    await screen.findByRole('heading', { name: 'Lobby' });
    // Wait until the catalogue answered (the placeholder is gone), then check.
    await vi.waitFor(() =>
      expect(screen.queryByText(/Checking whether the computer/)).not.toBeInTheDocument(),
    );
    expect(screen.queryByRole('heading', { name: 'Play vs computer' })).not.toBeInTheDocument();
  });

  const yourGame = (overrides: object = {}) => ({
    gameId: 'Bot23456',
    status: 'active',
    yourColor: 'white',
    opponent: { name: 'Stockfish · Level 5' },
    movesPlayed: 6,
    bot: BOT,
    takebacks: 0,
    createdAt: '2026-12-23T10:00:00.000Z',
    ...overrides,
  });

  it('your game is against a person → no Continue here; the lobby shows that game', async () => {
    backend(undefined, {
      currentGame: yourGame({ gameId: 'Ppl23456', bot: null, opponent: { name: 'bob' } }),
    });
    renderApp('/lobby');

    const card = (await screen.findByRole('heading', { name: 'Play vs computer' })).parentElement!;
    expect(await within(card).findByRole('link', { name: 'Choose a level' })).toBeInTheDocument();
    expect(within(card).queryByRole('link', { name: 'Continue' })).not.toBeInTheDocument();
  });

  it('a bot game in progress → Continue opens it', async () => {
    backend(undefined, { currentGame: yourGame() });
    renderApp('/lobby');

    const card = (await screen.findByRole('heading', { name: 'Play vs computer' })).parentElement!;
    expect(await within(card).findByRole('link', { name: 'Continue' })).toHaveAttribute(
      'href',
      '/game/Bot23456',
    );
    expect(within(card).queryByRole('link', { name: 'Choose a level' })).not.toBeInTheDocument();
  });
});

describe('the setup', () => {
  it('the levels come from the catalogue; the time is 10 minutes', async () => {
    backend();
    renderApp('/play/computer');

    const levels = await screen.findByRole('group', { name: 'Level' });
    const radios = within(levels).getAllByRole('radio');
    expect(radios).toHaveLength(3);
    expect(within(levels).getByRole('radio', { name: /Club ≈1650/ })).toBeInTheDocument();
    expect(
      within(levels).getByRole('radio', { name: /Maximum full strength/ }),
    ).toBeInTheDocument();
    expect(screen.getByText(/Time control:/).closest('p')).toHaveTextContent(
      'Time control: 10 minutes per player',
    );
  });

  it.each([
    ['Beginner', 1],
    ['Club', 5],
    ['Maximum', 8],
  ])('level %s → { level: %i }, with 10+0', async (name, level) => {
    const requests = backend();
    const user = userEvent.setup();
    renderApp('/play/computer');

    await user.click(await screen.findByRole('radio', { name: new RegExp(`^${name}`) }));
    await user.click(screen.getByRole('button', { name: 'Start game' }));

    expect(await findGamePage('AbCd2345')).toBeInTheDocument();
    expect(starts(requests).map((r) => r.body)).toEqual([
      { level, color: 'random', timeControl: TEN_MINUTES, visibility: 'public' },
    ]);
  });

  it.each(['White', 'Black', 'Random'])('colour %s is sent', async (label) => {
    const requests = backend();
    const user = userEvent.setup();
    renderApp('/play/computer');

    await user.click(await screen.findByRole('radio', { name: label }));
    await user.click(screen.getByRole('button', { name: 'Start game' }));

    await findGamePage('AbCd2345');
    expect(starts(requests)[0]?.body).toMatchObject({ color: label.toLowerCase() });
  });

  it('arrow keys move between levels (a radio group)', async () => {
    backend();
    const user = userEvent.setup();
    renderApp('/play/computer');

    const beginner = await screen.findByRole('radio', { name: /^Beginner/ });
    expect(beginner).toBeChecked();
    beginner.focus();
    await user.keyboard('{ArrowDown}');
    expect(screen.getByRole('radio', { name: /^Club/ })).toBeChecked();
  });

  it('Advanced: an exact Elo and think time replace the level; off again → back to the level', async () => {
    const requests = backend();
    const user = userEvent.setup();
    renderApp('/play/computer');

    await user.click(await screen.findByRole('radio', { name: /^Club/ }));
    await user.click(screen.getByText('Advanced'));
    const elo = screen.getByRole('slider', { name: 'Elo' });
    expect(elo).toBeDisabled();

    await user.click(screen.getByRole('checkbox', { name: /exact strength/ }));
    expect(screen.getByRole('group', { name: 'Level' })).toBeDisabled();
    expect(elo).toBeEnabled();
    expect(elo).toHaveAttribute('min', '1300');
    expect(elo).toHaveAttribute('max', '3200');
    expect(elo).toHaveValue('2250'); // the middle of the range

    // Range inputs step by `step` with the arrow keys in a browser; jsdom doesn't, so set them.
    expect(elo).toHaveAttribute('step', '50');
    fireEvent.change(elo, { target: { value: '2350' } });
    expect(elo).toHaveAttribute('aria-valuetext', '2350');
    const think = screen.getByRole('slider', { name: 'Think time per move' });
    expect(think).toHaveAttribute('step', '100');
    fireEvent.change(think, { target: { value: '900' } });
    expect(think).toHaveAttribute('aria-valuetext', '0.9 s');

    await user.click(screen.getByRole('button', { name: 'Start game' }));
    await findGamePage('AbCd2345');
    expect(starts(requests)[0]?.body).toEqual({
      elo: 2350,
      thinkMs: 900,
      color: 'random',
      timeControl: TEN_MINUTES,
      visibility: 'public',
    });
  });

  it('turning Advanced off goes back to the level chosen before', async () => {
    backend();
    const user = userEvent.setup();
    renderApp('/play/computer');

    await user.click(await screen.findByRole('radio', { name: /^Club/ }));
    await user.click(screen.getByText('Advanced'));
    const exact = screen.getByRole('checkbox', { name: /exact strength/ });
    await user.click(exact);
    await user.click(exact);
    expect(screen.getByRole('radio', { name: /^Club/ })).toBeChecked();
  });

  it('Spectators (#204): On at first; Off sends private; never remembered', async () => {
    const requests = backend();
    const user = userEvent.setup();
    const { unmount } = renderApp('/play/computer');

    const spectators = await screen.findByRole('switch', { name: 'Spectators' });
    expect(spectators).toHaveAttribute('aria-checked', 'true');
    await user.click(spectators);
    expect(spectators).toHaveAttribute('aria-checked', 'false');
    await user.click(screen.getByRole('button', { name: 'Start game' }));
    await findGamePage('AbCd2345');
    expect(starts(requests)[0]?.body).toMatchObject({ visibility: 'private' });
    unmount();

    renderApp('/play/computer');
    expect(await screen.findByRole('switch', { name: 'Spectators' })).toHaveAttribute(
      'aria-checked',
      'true',
    );
  });

  it('a double click sends one request', async () => {
    let release!: () => void;
    const answered = new Promise<void>((resolve) => (release = resolve));
    const requests = backend();
    const fetchStub = vi.mocked(fetch);
    const original = fetchStub.getMockImplementation()!;
    fetchStub.mockImplementation(async (url, init) => {
      if (String(url).endsWith('/games/bot')) await answered;
      return original(url, init);
    });
    const user = userEvent.setup();
    renderApp('/play/computer');

    const start = await screen.findByRole('button', { name: 'Start game' });
    await user.dblClick(start);
    expect(await screen.findByRole('button', { name: 'Starting…' })).toBeDisabled();
    await act(async () => release());

    await findGamePage('AbCd2345');
    expect(starts(requests)).toHaveLength(1);
  });
});

describe('remembered settings', () => {
  it('a started game remembers them; the next visit starts from them', async () => {
    backend();
    const user = userEvent.setup();
    const first = renderApp('/play/computer');
    await user.click(await screen.findByRole('radio', { name: /^Maximum/ }));
    await user.click(screen.getByRole('radio', { name: 'Black' }));
    await user.click(screen.getByRole('button', { name: 'Start game' }));
    await findGamePage('AbCd2345');
    first.unmount();

    expect(JSON.parse(localStorage.getItem(BOT_SETTINGS_KEY)!)).toEqual({
      strength: { kind: 'level', level: 8 },
      color: 'black',
    });
    renderApp('/play/computer');
    expect(await screen.findByRole('radio', { name: /^Maximum/ })).toBeChecked();
    expect(screen.getByRole('radio', { name: 'Black' })).toBeChecked();
  });

  it('a level the catalogue no longer has → the first level (the colour kept)', async () => {
    localStorage.setItem(
      BOT_SETTINGS_KEY,
      JSON.stringify({ strength: { kind: 'level', level: 7 }, color: 'white' }),
    );
    backend();
    renderApp('/play/computer');

    expect(await screen.findByRole('radio', { name: /^Beginner/ })).toBeChecked();
    expect(screen.getByRole('radio', { name: 'White' })).toBeChecked();
  });
});

describe('a refused start', () => {
  it('BOT_BUSY: a countdown from Retry-After; Retry works once it reaches zero', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    let busy = true;
    const requests = backend((r) =>
      r.path === '/games/bot' && busy
        ? { status: 503, body: errorBody('BOT_BUSY', 'Busy'), headers: { 'Retry-After': '3' } }
        : undefined,
    );
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    renderApp('/play/computer');

    await user.click(await screen.findByRole('button', { name: 'Start game' }));
    expect(await screen.findByText(/busy with other games\. Try again in 3 s/)).toBeInTheDocument();
    const retry = screen.getByRole('button', { name: 'Retry' });
    expect(retry).toBeDisabled();

    await act(() => vi.advanceTimersByTimeAsync(3_000));
    expect(screen.getByText(/You can try again now/)).toBeInTheDocument();
    busy = false;
    await user.click(screen.getByRole('button', { name: 'Retry' }));

    expect(await findGamePage('AbCd2345')).toBeInTheDocument();
    expect(starts(requests)).toHaveLength(2);
  });

  it.each([
    ['active', "You're already playing a game. Finish it first."],
    ['waiting', 'You already have a game waiting for an opponent. Cancel it first.'],
  ])(
    'GAME_IN_PROGRESS (%s, backend #175): what to do, and "Go to your game"',
    async (status, text) => {
      backend((r) =>
        r.path === '/games/bot'
          ? {
              status: 409,
              body: errorBody('GAME_IN_PROGRESS', 'x', { gameId: 'Your2345', status }),
            }
          : undefined,
      );
      const user = userEvent.setup();
      renderApp('/play/computer');

      await user.click(await screen.findByRole('button', { name: 'Start game' }));
      expect(await screen.findByText(text)).toBeInTheDocument();
      expect(screen.getByRole('link', { name: 'Go to your game' })).toHaveAttribute(
        'href',
        '/game/Your2345',
      );
    },
  );

  it('TOO_MANY_LIVE_GAMES (a full server): its message, no countdown; Start works again', async () => {
    const requests = backend((r) =>
      r.path === '/games/bot' && starts(requests).length === 1
        ? { status: 503, body: errorBody('TOO_MANY_LIVE_GAMES', 'Too many live games right now.') }
        : undefined,
    );
    const user = userEvent.setup();
    renderApp('/play/computer');

    await user.click(await screen.findByRole('button', { name: 'Start game' }));
    expect(await screen.findByText('Too many live games right now.')).toBeInTheDocument();
    expect(screen.queryByText(/Try again in \d+ s/)).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Start game' }));

    expect(await findGamePage('AbCd2345')).toBeInTheDocument();
  });

  it('BOT_UNAVAILABLE: a message; the catalogue is asked again and the setup closes', async () => {
    let enabled = true;
    backend((r) => {
      if (r.path === '/bots') {
        return { status: 200, body: enabled ? CATALOG : { ...CATALOG, enabled: false } };
      }
      if (r.path === '/games/bot') {
        enabled = false;
        return { status: 503, body: errorBody('BOT_UNAVAILABLE', 'x') };
      }
      return undefined;
    });
    const user = userEvent.setup();
    renderApp('/play/computer');

    await user.click(await screen.findByRole('button', { name: 'Start game' }));
    expect(
      await screen.findByText(/Games against the computer aren't available right now/),
    ).toBeInTheDocument();
    expect(await screen.findByRole('link', { name: 'Back to the lobby' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Start game' })).not.toBeInTheDocument();
  });

  it('VALIDATION_ERROR: the problem shows next to its field', async () => {
    backend((r) =>
      r.path === '/games/bot'
        ? {
            status: 400,
            body: errorBody('VALIDATION_ERROR', 'Invalid', [
              { path: 'elo', message: 'elo must be a whole number from 1300 to 3200' },
            ]),
          }
        : undefined,
    );
    const user = userEvent.setup();
    renderApp('/play/computer');

    await user.click(await screen.findByText('Advanced'));
    await user.click(screen.getByRole('checkbox', { name: /exact strength/ }));
    await user.click(screen.getByRole('button', { name: 'Start game' }));

    const message = await screen.findByText('elo must be a whole number from 1300 to 3200');
    expect(message.parentElement).toContainElement(screen.getByRole('slider', { name: 'Elo' }));
  });

  it('an unexpected 429 RATE_LIMITED: the general message, no bot text of its own (#178)', async () => {
    backend((r) =>
      r.path === '/games/bot'
        ? { status: 429, body: errorBody('RATE_LIMITED', 'Too many requests. Slow down.') }
        : undefined,
    );
    const user = userEvent.setup();
    renderApp('/play/computer');

    await user.click(await screen.findByRole('button', { name: 'Start game' }));
    expect(await screen.findByText('Too many requests. Slow down.')).toBeInTheDocument();
    expect(screen.queryByText(/Too many games started/)).not.toBeInTheDocument();
    // No countdown: Start can be pressed again.
    expect(screen.getByRole('button', { name: 'Start game' })).toBeEnabled();
  });

  it('bot games switched off → the setup says so, with a way back', async () => {
    backend(undefined, { catalog: { ...CATALOG, enabled: false, engine: null, custom: null } });
    renderApp('/play/computer');

    expect(await screen.findByRole('link', { name: 'Back to the lobby' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Start game' })).not.toBeInTheDocument();
  });
});

describe('the Stockfish credit (#62)', () => {
  it("under the setup: the engine's name, its project, licence and source, and the Credits page", async () => {
    backend();
    renderApp('/play/computer');
    await screen.findByRole('group', { name: 'Level' });

    expect(screen.getByRole('link', { name: 'Stockfish 17' })).toHaveAttribute(
      'href',
      'https://stockfishchess.org',
    );
    expect(screen.getByRole('link', { name: 'GNU GPL v3' })).toHaveAttribute(
      'href',
      'https://www.gnu.org/licenses/gpl-3.0.html',
    );
    expect(screen.getByRole('link', { name: 'source code' })).toHaveAttribute(
      'href',
      'https://github.com/official-stockfish/Stockfish',
    );
    expect(screen.getByRole('link', { name: 'Credits' })).toHaveAttribute(
      'href',
      '/docs/user-guide#credits',
    );
  });

  it('shown even while games against the computer are off (no engine name: "Stockfish")', async () => {
    backend(undefined, { catalog: { ...CATALOG, enabled: false, engine: null } });
    renderApp('/play/computer');
    await screen.findByText(/aren't available right now/);

    expect(screen.getByRole('link', { name: 'Stockfish' })).toHaveAttribute(
      'href',
      'https://stockfishchess.org',
    );
  });
});
