/**
 * F5: Past games (/past-games: filter, pages) and the replay of one game (/past-games/:id).
 */
import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  ALICE_USER,
  errorBody,
  fakeBackend,
  renderApp,
  useFakeWebSocket,
  type FakeResponse,
  type SentRequest,
} from '../../../test/helpers.tsx';
import {
  type PastGame,
  type PastGameSummary,
  type PastGamesPage,
} from '../../../entities/game/index.ts';

beforeEach(() => {
  useFakeWebSocket();
  vi.stubGlobal('scrollTo', vi.fn()); // changing page scrolls to the top; jsdom can't scroll
});

/** alice logged in; `extra` answers the requests a test is about. */
function backend(extra: (request: SentRequest) => FakeResponse | undefined) {
  return fakeBackend((request) => {
    const answer = extra(request);
    if (answer) return answer;
    if (request.path === '/me') return { status: 200, body: { user: ALICE_USER } };
    if (request.path === '/me/game') return { status: 200, body: null };
    return undefined;
  });
}

const summary = (overrides: Partial<PastGameSummary> = {}): PastGameSummary => ({
  gameId: 'Past2345',
  bot: null,
  takebacks: 0,
  assisted: false,
  hintsUsed: 0,
  yourColor: 'white',
  opponent: { name: 'bob' },
  result: { winner: 'white', reason: 'checkmate' },
  outcome: 'win',
  movesPlayed: 23,
  endedAt: '2026-12-01T10:00:00.000Z',
  ...overrides,
});

const pageOf = (games: PastGameSummary[], overrides: Partial<PastGamesPage> = {}) => ({
  games,
  page: 1,
  pageSize: 20,
  total: games.length,
  totalPages: games.length > 0 ? 1 : 0,
  ...overrides,
});

/** The /me/past-games requests made, as "result:page" (e.g. "all:1"). */
const historyQueries = (requests: SentRequest[]) =>
  requests
    .filter((r) => r.path.startsWith('/me/past-games?'))
    .map((r) => {
      const params = new URLSearchParams(r.path.split('?')[1]);
      return `${params.get('result')}:${params.get('page')}`;
    });

describe('the list', () => {
  it('one row per game: outcome, opponent, result, moves; each opens the replay', async () => {
    const requests = backend((r) =>
      r.path.startsWith('/me/past-games?')
        ? {
            status: 200,
            body: pageOf([
              summary(),
              summary({
                gameId: 'Lost2345',
                yourColor: 'black',
                opponent: { name: 'carol' },
                result: { winner: 'white', reason: 'resignation' },
                outcome: 'loss',
                movesPlayed: 8,
              }),
            ]),
          }
        : undefined,
    );
    renderApp('/past-games');

    const rows = within(await screen.findByRole('list')).getAllByRole('link');
    expect(rows.map((row) => row.getAttribute('href'))).toEqual([
      '/past-games/Past2345',
      '/past-games/Lost2345',
    ]);
    expect(rows[0]).toHaveTextContent('Won');
    expect(rows[0]).toHaveTextContent('vs bob');
    expect(rows[0]).toHaveTextContent('Checkmate.');
    expect(rows[0]).toHaveTextContent('23 moves');
    expect(rows[1]).toHaveTextContent('Lost');
    expect(rows[1]).toHaveTextContent('vs carol');
    expect(screen.getByText('Showing 1–2 of 2')).toBeInTheDocument();
    expect(screen.queryByRole('navigation', { name: 'Pages' })).not.toBeInTheDocument();
    expect(historyQueries(requests)).toEqual(['all:1']);
    expect(requests.at(-1)?.withCookies).toBe(true);
  });

  it('your record above the list: games, won, lost, drawn', async () => {
    backend((r) => {
      if (r.path === '/me/stats?opponent=human') {
        return { status: 200, body: { played: 7, wins: 4, losses: 2, draws: 1 } };
      }
      return r.path.startsWith('/me/past-games?')
        ? { status: 200, body: pageOf([summary()]) }
        : undefined;
    });
    renderApp('/past-games');

    const record = await screen.findByRole('region', { name: 'Your record vs people' });
    expect(record).toHaveTextContent(/7\s*Games/);
    expect(record).toHaveTextContent(/4\s*Won/);
    expect(record).toHaveTextContent(/2\s*Lost/);
    expect(record).toHaveTextContent(/1\s*Drawn/);
  });

  it('no games yet → no record boxes, just "No finished games yet."', async () => {
    backend((r) => {
      if (r.path === '/me/stats?opponent=human') {
        return { status: 200, body: { played: 0, wins: 0, losses: 0, draws: 0 } };
      }
      return r.path.startsWith('/me/past-games?') ? { status: 200, body: pageOf([]) } : undefined;
    });
    renderApp('/past-games');

    expect(await screen.findByText('No finished games yet.')).toBeInTheDocument();
    expect(screen.queryByLabelText('Your record')).not.toBeInTheDocument();
  });

  it('an aborted bot game (#58): "Aborted", and why', async () => {
    backend((r) =>
      r.path.startsWith('/me/past-games?')
        ? {
            status: 200,
            body: pageOf([
              summary({
                opponent: { name: 'Stockfish · Level 5' },
                result: { winner: null, reason: 'aborted' },
                outcome: 'aborted',
                movesPlayed: 0,
                bot: { color: 'black', name: 'Stockfish · Level 5', level: 5, elo: 1650 },
              }),
            ]),
          }
        : undefined,
    );
    renderApp('/past-games');

    const [row] = within(await screen.findByRole('list')).getAllByRole('link');
    expect(row).toHaveTextContent('Aborted');
    expect(row).toHaveTextContent("This game won't count.");
  });

  it('a filter → asks for those games from page 1; the chosen filter is marked', async () => {
    const requests = backend((r) =>
      r.path.startsWith('/me/past-games?') ? { status: 200, body: pageOf([summary()]) } : undefined,
    );
    const user = userEvent.setup();
    renderApp('/past-games?page=2');
    await screen.findByText(/Showing/);

    const filters = screen.getByRole('group', { name: 'Filter by result' });
    await user.click(within(filters).getByRole('button', { name: 'Lost' }));

    await screen.findByText(/Showing/);
    expect(historyQueries(requests)).toEqual(['all:2', 'loss:1']);
    expect(within(filters).getByRole('button', { name: 'Lost' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    expect(within(filters).getByRole('button', { name: 'All' })).toHaveAttribute(
      'aria-pressed',
      'false',
    );
  });

  it('pages at the end of the list: first, last, the ones around the current; Next/Previous', async () => {
    const requests = backend((r) => {
      if (!r.path.startsWith('/me/past-games?')) return undefined;
      const page = Number(new URLSearchParams(r.path.split('?')[1]).get('page'));
      const games = Array.from({ length: 20 }, (_, i) => summary({ gameId: `G${page}x${i}` }));
      return { status: 200, body: pageOf(games, { page, total: 200, totalPages: 10 }) };
    });
    const user = userEvent.setup();
    renderApp('/past-games?page=5');

    const pages = await screen.findByRole('navigation', { name: 'Pages' });
    const numbers = within(pages)
      .getAllByRole('button')
      .map((b) => b.textContent);
    expect(numbers).toEqual(['← Previous', '1', '4', '5', '6', '10', 'Next →']);
    expect(within(pages).getByRole('button', { name: '5' })).toHaveAttribute(
      'aria-current',
      'page',
    );
    expect(screen.getByText('Showing 81–100 of 200')).toBeInTheDocument();

    await user.click(within(pages).getByRole('button', { name: 'Next →' }));
    await screen.findByText('Showing 101–120 of 200');
    await user.click(screen.getByRole('button', { name: '10' }));
    await screen.findByText('Showing 181–200 of 200');

    expect(screen.getByRole('button', { name: 'Next →' })).toBeDisabled();
    expect(historyQueries(requests)).toEqual(['all:5', 'all:6', 'all:10']);
  });

  it('the next page loading → the current one stays shown, dimmed and marked busy (#50)', async () => {
    backend((r) => {
      if (!r.path.startsWith('/me/past-games?')) return undefined;
      const page = Number(new URLSearchParams(r.path.split('?')[1]).get('page'));
      const games = Array.from({ length: 20 }, (_, i) => summary({ gameId: `G${page}x${i}` }));
      return { status: 200, body: pageOf(games, { page, total: 40, totalPages: 2 }) };
    });
    let answerPage2!: () => void;
    const page2 = new Promise<void>((resolve) => {
      answerPage2 = resolve;
    });
    const fetchBefore = globalThis.fetch;
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string, init?: RequestInit) => {
        if (String(url).includes('page=2')) await page2;
        return fetchBefore(url, init);
      }),
    );
    const user = userEvent.setup();
    renderApp('/past-games');
    await screen.findByText('Showing 1–20 of 40');

    await user.click(screen.getByRole('button', { name: 'Next →' }));

    // Page 1 still there (no spinner), busy until page 2 arrives.
    const shown = screen.getByText('Showing 1–20 of 40');
    expect(shown.closest('[aria-busy]')).toHaveAttribute('aria-busy', 'true');
    expect(screen.queryByText('Loading…')).not.toBeInTheDocument();
    answerPage2();
    expect(await screen.findByText('Showing 21–40 of 40')).toBeInTheDocument();
    expect(screen.getByText('Showing 21–40 of 40').closest('[aria-busy]')).toHaveAttribute(
      'aria-busy',
      'false',
    );
  });

  it('coming back to Past games asks again: a game that just ended shows', async () => {
    let finished = [summary({ gameId: 'Old12345' })];
    const requests = backend((r) =>
      r.path.startsWith('/me/past-games?')
        ? { status: 200, body: pageOf(finished) }
        : r.path === '/me/stats?opponent=human'
          ? {
              status: 200,
              body: { played: finished.length, wins: finished.length, losses: 0, draws: 0 },
            }
          : undefined,
    );
    const user = userEvent.setup();
    renderApp('/past-games');
    await screen.findByRole('link', { name: /bob/ });

    await user.click(screen.getByRole('link', { name: 'Lobby' }));
    await screen.findByRole('heading', { name: 'Lobby' });
    finished = [summary({ gameId: 'New12345', opponent: { name: 'carol' } }), ...finished];
    await user.click(screen.getByRole('link', { name: 'Past games' }));

    expect(await screen.findByRole('link', { name: /carol/ })).toBeInTheDocument();
    expect(historyQueries(requests)).toEqual(['all:1', 'all:1']);
    expect(requests.filter((r) => r.path === '/me/stats?opponent=human')).toHaveLength(2);
  });

  it.each([
    ['/past-games', 'No finished games yet.'],
    ['/past-games?result=draw', 'No games match these filters yet.'],
  ])('%s with no games → %j', async (path, text) => {
    backend((r) =>
      r.path.startsWith('/me/past-games?') ? { status: 200, body: pageOf([]) } : undefined,
    );
    renderApp(path);

    expect(await screen.findByText(text)).toBeInTheDocument();
  });

  it('a page past the end → says so, with a way to page 1', async () => {
    backend((r) =>
      r.path.startsWith('/me/past-games?')
        ? { status: 200, body: pageOf([], { page: 9, total: 3, totalPages: 1 }) }
        : undefined,
    );
    renderApp('/past-games?page=9');

    expect(await screen.findByText(/There is no page 9\./)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Go to page 1' })).toBeInTheDocument();
  });

  it('the server fails → an error message', async () => {
    backend((r) =>
      r.path.startsWith('/me/past-games?')
        ? { status: 500, body: errorBody('INTERNAL_ERROR', 'x') }
        : undefined,
    );
    renderApp('/past-games');

    expect(await screen.findByRole('alert')).toHaveTextContent('Could not load your past games.');
  });
});

// ── The replay ───────────────────────────────────────────────────────────────

const pastGame = (overrides: Partial<PastGame> = {}): PastGame => ({
  gameId: 'Past2345',
  hintPlies: [],
  bot: null,
  takebacks: 0,
  assisted: false,
  hintsUsed: 0,
  white: { name: 'alice' },
  black: { name: 'bob' },
  yourColor: 'white',
  result: { winner: 'black', reason: 'resignation' },
  outcome: 'loss',
  timeControl: { initialMs: 600_000, incrementMs: 0 },
  finalClock: { whiteMs: 500_000, blackMs: 540_000 },
  finalFen: 'rnbqkbnr/pppp1ppp/8/4p3/4P3/5N2/PPPP1PPP/RNBQKB1R b KQkq - 1 2',
  movesPlayed: 3,
  moves: [
    { color: 'white', from: 'e2', to: 'e4', san: 'e4', clockMsLeft: 590_000 },
    { color: 'black', from: 'e7', to: 'e5', san: 'e5', clockMsLeft: 580_000 },
    { color: 'white', from: 'g1', to: 'f3', san: 'Nf3', clockMsLeft: 570_000 },
  ],
  rematchOf: null,
  createdAt: '2026-12-01T09:50:00.000Z',
  startedAt: '2026-12-01T09:51:00.000Z',
  endedAt: '2026-12-01T10:00:00.000Z',
  ...overrides,
});

function openReplay(game: PastGame | FakeResponse) {
  const response = 'status' in game ? game : { status: 200, body: game };
  const requests = backend((r) => (r.path.startsWith('/me/past-games/') ? response : undefined));
  renderApp('/past-games/Past2345');
  return requests;
}

/** The highlighted move in the move strip (its SAN), or undefined at the start. */
function currentMove(): string | null | undefined {
  return document.querySelector('[aria-current="step"]')?.textContent;
}

describe('the replay', () => {
  it('opens on the final position: result, players, final clocks, all moves', async () => {
    const requests = openReplay(pastGame());

    expect(await screen.findByText('Move 3 of 3')).toBeInTheDocument();
    expect(requests.filter((r) => r.path === '/me/past-games/Past2345')).toHaveLength(1);
    expect(screen.getByRole('heading', { name: 'Game Past2345' })).toBeInTheDocument();
    expect(screen.getByText('You lost')).toBeInTheDocument();
    expect(screen.getByText('You resigned.')).toBeInTheDocument();
    expect(screen.getByText(/— you/).parentElement).toHaveTextContent('alice — you');
    expect(screen.getByText('8:20')).toBeInTheDocument(); // white's final clock
    expect(screen.getByText('9:00')).toBeInTheDocument(); // black's
    expect(currentMove()).toBe('Nf3');
    expect(screen.getByRole('button', { name: 'Next move' })).toBeDisabled();
  });

  it('step buttons go back and forth; the clocks follow the moves', async () => {
    openReplay(pastGame());
    const user = userEvent.setup();
    await screen.findByText('Move 3 of 3');

    await user.click(screen.getByRole('button', { name: 'Previous move' }));
    expect(screen.getByText('Move 2 of 3')).toBeInTheDocument();
    expect(currentMove()).toBe('e5');
    expect(screen.getByText('9:50')).toBeInTheDocument(); // white after e4
    expect(screen.getByText('9:40')).toBeInTheDocument(); // black after e5

    await user.click(screen.getByRole('button', { name: 'First position' }));
    expect(screen.getByText('Start')).toBeInTheDocument();
    expect(currentMove()).toBeUndefined();
    expect(screen.getAllByText('10:00')).toHaveLength(2);
    expect(screen.getByRole('button', { name: 'Previous move' })).toBeDisabled();

    await user.click(screen.getByRole('button', { name: 'Next move' }));
    expect(screen.getByText('Move 1 of 3')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Last position' }));
    expect(screen.getByText('Move 3 of 3')).toBeInTheDocument();
  });

  it('the arrow keys, Home and End step too; clicking a move jumps to it', async () => {
    openReplay(pastGame());
    const user = userEvent.setup();
    await screen.findByText('Move 3 of 3');

    // The key listener is attached by an effect, which React may run a moment after showing the
    // page: press Home until it takes effect (pressing it again changes nothing).
    await waitFor(() => {
      fireEvent.keyDown(window, { key: 'Home' });
      expect(screen.getByText('Start')).toBeInTheDocument();
    });
    fireEvent.keyDown(window, { key: 'ArrowRight' });
    fireEvent.keyDown(window, { key: 'ArrowRight' });
    expect(screen.getByText('Move 2 of 3')).toBeInTheDocument();
    fireEvent.keyDown(window, { key: 'ArrowLeft' });
    expect(screen.getByText('Move 1 of 3')).toBeInTheDocument();
    fireEvent.keyDown(window, { key: 'End' });
    expect(screen.getByText('Move 3 of 3')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Move 2: Black e5' }));
    expect(screen.getByText('Move 2 of 3')).toBeInTheDocument();
  });

  it('the move strip: one line in notation with move numbers; the current move in plain English', async () => {
    openReplay(pastGame());
    const user = userEvent.setup();
    await screen.findByText('Move 3 of 3');

    expect(screen.getByRole('list', { name: 'Moves' })).toHaveTextContent('1.e4e52.Nf3');
    expect(screen.getByText('White: Knight g1 to f3')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Move 1: White e4' }));
    expect(currentMove()).toBe('e4');
    expect(screen.getByText('White: Pawn e2 to e4')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'First position' }));
    expect(screen.queryByText(/^White: |^Black: /)).not.toBeInTheDocument();
  });

  it('a game with no moves at all (draw before move 1) → "No moves were played"', async () => {
    openReplay(
      pastGame({
        moves: [],
        movesPlayed: 0,
        result: { winner: null, reason: 'draw_agreed' },
        outcome: 'draw',
      }),
    );

    expect(await screen.findByText('No moves were played in this game.')).toBeInTheDocument();
  });

  it('not one of your games → "Game not found. Try refreshing the page." (the header has the way back)', async () => {
    openReplay({ status: 404, body: errorBody('GAME_NOT_FOUND', 'Game not found') });

    expect(await screen.findByText('Game not found. Try refreshing the page.')).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: /Back to/ })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Back' })).toBeInTheDocument();
  });

  it("a 404 is asked once, never retried, also under the app's retry rule (backend #177)", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    try {
      const requests = backend((r) =>
        r.path.startsWith('/me/past-games/')
          ? { status: 404, body: errorBody('GAME_NOT_FOUND', 'Game not found') }
          : undefined,
      );
      renderApp('/past-games/Past2345', [], { appRetries: true });

      expect(
        await screen.findByText('Game not found. Try refreshing the page.'),
      ).toBeInTheDocument();
      await act(() => vi.advanceTimersByTimeAsync(10_000)); // longer than any retry would wait
      expect(requests.filter((r) => r.path === '/me/past-games/Past2345')).toHaveLength(1);
    } finally {
      vi.useRealTimers();
    }
  });

  it('the server failing (503) → retried twice (the app\'s rule), then "Could not load the game"', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    try {
      const requests = backend((r) =>
        r.path.startsWith('/me/past-games/')
          ? { status: 503, body: errorBody('SERVICE_UNAVAILABLE', 'Unavailable') }
          : undefined,
      );
      renderApp('/past-games/Past2345', [], { appRetries: true });

      await act(() => vi.advanceTimersByTimeAsync(10_000)); // past both retry delays (1 s, 2 s)
      expect(
        await screen.findByText('Could not load the game. Please try again.'),
      ).toBeInTheDocument();
      expect(requests.filter((r) => r.path === '/me/past-games/Past2345')).toHaveLength(3);
    } finally {
      vi.useRealTimers();
    }
  });
});

describe('public or private, and names that open profiles (#182)', () => {
  it('the list: a Public or Private badge on each game (none from an older server); the row stays one link', async () => {
    backend((r) =>
      r.path.startsWith('/me/past-games?')
        ? {
            status: 200,
            body: pageOf([
              summary({ gameId: 'Publ2345', visibility: 'public' }),
              summary({ gameId: 'Priv2345', visibility: 'private' }),
              summary({ gameId: 'Oldg2345' }),
            ]),
          }
        : undefined,
    );
    renderApp('/past-games');

    const row = (id: string) =>
      waitFor(() => {
        const link = screen
          .getAllByRole('link')
          .find((l) => l.getAttribute('href') === `/past-games/${id}`);
        expect(link).toBeDefined();
        return link!;
      });
    expect(await row('Publ2345')).toHaveTextContent('Spectators On');
    expect(await row('Priv2345')).toHaveTextContent('Spectators Off');
    expect(await row('Oldg2345')).not.toHaveTextContent(/Spectators/);
    // No link inside a row link: the opponent's name is plain text here.
    expect(within(await row('Publ2345')).queryByRole('link')).not.toBeInTheDocument();
  });

  it('the replay: who can see it, and both names open their profiles', async () => {
    openReplay(pastGame({ visibility: 'private' }));

    await screen.findByText('Move 3 of 3');
    expect(screen.getByText('Spectators Off').parentElement).toHaveTextContent(
      'Spectators Off · only you two can see it',
    );
    for (const link of screen.getAllByRole('link', { name: 'bob' })) {
      expect(link).toHaveAttribute('href', '/players/bob');
    }
    expect(screen.getByRole('link', { name: 'alice' })).toHaveAttribute('href', '/players/alice');
  });

  it('a game against the computer: the computer is no link', async () => {
    openReplay(
      pastGame({
        white: { name: 'alice' },
        black: { name: 'Vera' },
        yourColor: 'white',
        bot: { color: 'black', name: 'Vera', level: 3, elo: 1200, characterId: null },
        visibility: 'public',
      }),
    );

    await screen.findByText('Move 3 of 3');
    expect(screen.queryByRole('link', { name: /Vera/ })).not.toBeInTheDocument();
    expect(screen.getByText('Spectators On').parentElement).toHaveTextContent(
      'Spectators On · on your profile',
    );
  });
});
