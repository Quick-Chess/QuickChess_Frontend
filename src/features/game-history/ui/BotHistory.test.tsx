/**
 * Games against the computer in Past games, the replay, the record and the lobby (#61).
 */
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  ALICE_USER,
  fakeBackend,
  renderApp,
  useFakeWebSocket,
  type FakeResponse,
  type SentRequest,
} from '../../../test/helpers.tsx';
import type {
  BotView,
  GameSummary,
  PastGame,
  PastGameSummary,
} from '../../../entities/game/index.ts';

beforeEach(() => {
  useFakeWebSocket();
  vi.stubGlobal('scrollTo', vi.fn());
});

const LEVEL_5: BotView = { color: 'black', name: 'Stockfish · Level 5', level: 5, elo: 1650 };
const VERA: BotView = { ...LEVEL_5, name: 'Vera · Level 5', characterId: 'vera' };
const ELO_1800: BotView = { color: 'black', name: 'Stockfish · 1800', level: null, elo: 1800 };
const NO_GAMES = { played: 0, wins: 0, losses: 0, draws: 0 };

function backend(extra: (request: SentRequest) => FakeResponse | undefined = () => undefined) {
  return fakeBackend((request) => {
    const answer = extra(request);
    if (answer) return answer;
    if (request.path === '/me') return { status: 200, body: { user: ALICE_USER } };
    if (request.path === '/me/game') return { status: 200, body: null };
    if (request.path.startsWith('/me/stats')) return { status: 200, body: NO_GAMES };
    if (request.path === '/bots') {
      return {
        status: 200,
        body: { enabled: false, engine: null, levels: [], custom: null, timeControls: [] },
      };
    }
    return undefined;
  });
}

const summary = (overrides: Partial<PastGameSummary> = {}): PastGameSummary => ({
  gameId: 'Bot12345',
  bot: LEVEL_5,
  takebacks: 0,
  assisted: false,
  hintsUsed: 0,
  yourColor: 'white',
  opponent: { name: 'Stockfish · Level 5' },
  result: { winner: 'white', reason: 'checkmate' },
  outcome: 'win',
  movesPlayed: 31,
  endedAt: '2026-12-01T10:00:00.000Z',
  ...overrides,
});

const pageOf = (games: PastGameSummary[]) => ({
  games,
  page: 1,
  pageSize: 20,
  total: games.length,
  totalPages: games.length > 0 ? 1 : 0,
});

const listAnswer = (games: PastGameSummary[]) => (r: SentRequest) =>
  r.path.startsWith('/me/past-games?') ? { status: 200, body: pageOf(games) } : undefined;

/** The `opponent` asked for in each /me/past-games request. */
const opponentsAsked = (requests: SentRequest[]) =>
  requests
    .filter((r) => r.path.startsWith('/me/past-games?'))
    .map((r) => new URLSearchParams(r.path.split('?')[1]).get('opponent'));

describe('Past games: the opponent filter', () => {
  it('All / People / Computer: changes the request and the address, back to page 1', async () => {
    const requests = backend(listAnswer([summary()]));
    const { router } = renderApp('/past-games?result=win&page=2');
    const user = userEvent.setup();
    const filter = await screen.findByRole('group', { name: 'Filter by opponent' });
    expect(within(filter).getByRole('button', { name: 'All' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );

    await user.click(within(filter).getByRole('button', { name: 'Computer' }));
    await waitFor(() => expect(opponentsAsked(requests).at(-1)).toBe('bot'));
    expect(router.state.location.search).toBe('?result=win&opponent=bot');
    expect(within(filter).getByRole('button', { name: 'Computer' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );

    await user.click(within(filter).getByRole('button', { name: 'People' }));
    await waitFor(() => expect(opponentsAsked(requests).at(-1)).toBe('human'));
    expect(router.state.location.search).toBe('?result=win&opponent=human');
  });

  it('kept in the address: a reload or a shared link opens with it', async () => {
    const requests = backend(listAnswer([]));
    renderApp('/past-games?opponent=bot');

    expect(await screen.findByText('No games match these filters yet.')).toBeInTheDocument();
    expect(opponentsAsked(requests)).toEqual(['bot']);
  });

  it('an unknown value is All', async () => {
    const requests = backend(listAnswer([summary()]));
    renderApp('/past-games?opponent=robots');
    await screen.findByRole('link', { name: /Stockfish/ });
    expect(opponentsAsked(requests)).toEqual(['all']);
  });
});

describe('Past games: a game against the computer', () => {
  it('a level: the computer icon and "vs Stockfish · Level 5 (≈1650)"', async () => {
    backend(listAnswer([summary()]));
    renderApp('/past-games');

    const row = await screen.findByRole('link', { name: /Stockfish · Level 5 \(≈1650\)/ });
    expect(within(row).getByRole('img', { name: 'Computer' })).toBeInTheDocument();
    expect(row).toHaveTextContent('vs Stockfish · Level 5 (≈1650)');
    expect(row).toHaveAttribute('href', '/past-games/Bot12345');
  });

  it('a character (#127): its face and name, from the saved character id', async () => {
    backend(listAnswer([summary({ bot: VERA, opponent: { name: 'Vera · Level 5' } })]));
    renderApp('/past-games');

    const row = await screen.findByRole('link', { name: /Vera · Level 5 \(≈1650\)/ });
    expect(within(row).getByRole('img', { name: 'Computer' })).toHaveAttribute(
      'data-avatar',
      'vera',
    );
  });

  it('a game from before characters: the neutral face', async () => {
    backend(listAnswer([summary()]));
    renderApp('/past-games');

    const row = await screen.findByRole('link', { name: /Stockfish · Level 5/ });
    expect(within(row).getByRole('img', { name: 'Computer' })).toHaveAttribute(
      'data-avatar',
      'fallback',
    );
  });

  it('a custom strength: "vs Stockfish · Elo 1800"', async () => {
    backend(listAnswer([summary({ bot: ELO_1800, opponent: { name: 'Stockfish · 1800' } })]));
    renderApp('/past-games');
    expect(await screen.findByRole('link', { name: /Stockfish · Elo 1800/ })).toBeInTheDocument();
  });

  it('badges: Assisted (takebacks or hints), Aborted; a person has no computer icon', async () => {
    backend(
      listAnswer([
        summary({ gameId: 'Help2345', takebacks: 2, assisted: true }),
        summary({
          gameId: 'Abrt2345',
          outcome: 'aborted',
          result: { winner: null, reason: 'aborted', abortedBecause: 'no_first_move' },
        }),
        summary({ gameId: 'Pers2345', bot: null, opponent: { name: 'bob' } }),
      ]),
    );
    renderApp('/past-games');

    const [assisted, aborted, person] = await screen.findAllByRole('link', { name: /vs/ });
    expect(within(assisted!).getByText('Assisted')).toBeInTheDocument();
    expect(within(aborted!).getByText('Aborted')).toBeInTheDocument();
    expect(within(aborted!).queryByText('Assisted')).not.toBeInTheDocument();
    expect(within(person!).queryByRole('img', { name: 'Computer' })).not.toBeInTheDocument();
    expect(within(person!).queryByText('Assisted')).not.toBeInTheDocument();
  });
});

describe('your record: vs people and vs computer', () => {
  const stats = (human: object, bot: object) => (r: SentRequest) => {
    if (r.path === '/me/stats?opponent=human') return { status: 200, body: human };
    if (r.path === '/me/stats?opponent=bot') return { status: 200, body: bot };
    return listAnswer([summary()])(r);
  };

  it("two cards, each its own record, and what doesn't count", async () => {
    backend(
      stats(
        { played: 7, wins: 4, losses: 2, draws: 1 },
        { played: 3, wins: 1, losses: 2, draws: 0 },
      ),
    );
    renderApp('/past-games');

    const people = await screen.findByRole('region', { name: 'Your record vs people' });
    const computer = await screen.findByRole('region', { name: 'Your record vs computer' });
    expect(people).toHaveTextContent(/7\s*Games.*4\s*Won.*2\s*Lost.*1\s*Drawn/);
    expect(computer).toHaveTextContent(/3\s*Games.*1\s*Won.*2\s*Lost.*0\s*Drawn/);
    expect(
      screen.getByText("Aborted games and games with takebacks or hints don't count."),
    ).toBeInTheDocument();
  });

  it('never played the computer → only the people card, no note', async () => {
    backend(stats({ played: 2, wins: 1, losses: 1, draws: 0 }, NO_GAMES));
    renderApp('/past-games');

    await screen.findByRole('region', { name: 'Your record vs people' });
    expect(
      screen.queryByRole('region', { name: 'Your record vs computer' }),
    ).not.toBeInTheDocument();
    expect(screen.queryByText(/don't count/)).not.toBeInTheDocument();
  });

  it('only the computer → only its card', async () => {
    backend(stats(NO_GAMES, { played: 1, wins: 0, losses: 1, draws: 0 }));
    renderApp('/past-games');

    await screen.findByRole('region', { name: 'Your record vs computer' });
    expect(screen.queryByRole('region', { name: 'Your record vs people' })).not.toBeInTheDocument();
  });
});

describe('the replay of a game against the computer', () => {
  const saved = (overrides: Partial<PastGame> = {}): PastGame => ({
    gameId: 'Bot12345',
    hintPlies: [],
    bot: LEVEL_5,
    takebacks: 0,
    assisted: false,
    hintsUsed: 0,
    white: { name: 'alice' },
    black: { name: 'Stockfish · Level 5' },
    yourColor: 'white',
    result: { winner: 'black', reason: 'checkmate' },
    outcome: 'loss',
    timeControl: { initialMs: 600_000, incrementMs: 0 },
    finalClock: { whiteMs: 500_000, blackMs: 540_000 },
    finalFen: 'rnbqkbnr/pppp1ppp/8/4p3/4P3/8/PPPP1PPP/RNBQKBNR w KQkq - 0 2',
    movesPlayed: 2,
    moves: [
      { color: 'white', from: 'e2', to: 'e4', san: 'e4', clockMsLeft: 590_000 },
      { color: 'black', from: 'e7', to: 'e5', san: 'e5', clockMsLeft: 580_000 },
    ],
    rematchOf: null,
    createdAt: '2026-12-01T09:50:00.000Z',
    startedAt: '2026-12-01T09:51:00.000Z',
    endedAt: '2026-12-01T10:00:00.000Z',
    ...overrides,
  });
  const openReplay = (game: PastGame) => {
    backend((r) =>
      r.path === `/me/past-games/${game.gameId}` ? { status: 200, body: game } : undefined,
    );
    renderApp(`/past-games/${game.gameId}`);
  };

  it("the header and the computer's bar: its name and strength", async () => {
    openReplay(saved());

    await screen.findByRole('heading', { name: /Game Bot12345/ });
    expect(screen.getAllByText('Stockfish · Level 5 (≈1650)')).toHaveLength(2);
    expect(screen.getAllByRole('img', { name: 'Computer' })).toHaveLength(2);
    expect(screen.queryByText(/don't count/)).not.toBeInTheDocument();
  });

  it('a character (#127): "Vera wins" and her face in the header and bar', async () => {
    openReplay(saved({ bot: VERA, black: { name: 'Vera · Level 5' } }));

    await screen.findByRole('heading', { name: /Game Bot12345/ });
    expect(screen.getByText('Vera wins')).toBeInTheDocument();
    const faces = screen.getAllByRole('img', { name: 'Computer' });
    expect(faces.map((face) => face.getAttribute('data-avatar'))).toEqual(['vera', 'vera']);
  });

  it('assisted: the badge and what was used', async () => {
    openReplay(saved({ assisted: true, takebacks: 2, hintsUsed: 1 }));

    expect(await screen.findByText('Assisted')).toBeInTheDocument();
    expect(
      screen.getByText(
        "Played with 2 takebacks and 1 hint, so this game doesn't count in your record.",
      ),
    ).toBeInTheDocument();
  });

  it('aborted: the badge and that it does not count', async () => {
    openReplay(
      saved({
        outcome: 'aborted',
        result: { winner: null, reason: 'aborted', abortedBecause: 'engine_failure' },
        moves: [],
        movesPlayed: 0,
      }),
    );

    expect(await screen.findByText('Aborted')).toBeInTheDocument();
    expect(screen.getByText("Aborted games don't count in your record.")).toBeInTheDocument();
  });
});

describe('the lobby: a game against the computer in progress', () => {
  const current = (overrides: Partial<GameSummary> = {}): GameSummary => ({
    gameId: 'Live2345',
    status: 'active',
    matchmaking: false,
    yourColor: 'white',
    opponent: { name: 'Stockfish · Level 5' },
    movesPlayed: 12,
    bot: LEVEL_5,
    takebacks: 0,
    createdAt: '2026-12-01T10:00:00.000Z',
    ...overrides,
  });

  it("listed with the computer's name and strength, and Continue → the game", async () => {
    backend((r) => (r.path === '/me/game' ? { status: 200, body: current() } : undefined));
    renderApp('/lobby');

    const games = await screen.findByRole('heading', { name: 'Your current game' });
    const row = within(games.parentElement!).getByRole('link', { name: /Stockfish/ });
    expect(row).toHaveTextContent('vs Stockfish · Level 5 (≈1650)');
    expect(row).toHaveTextContent('In progress · 12 moves');
    expect(row).toHaveTextContent('Continue');
    expect(within(row).getByRole('img', { name: 'Computer' })).toBeInTheDocument();
    expect(row).toHaveAttribute('href', '/game/Live2345');
  });

  it("a character's game: her face and name", async () => {
    backend((r) =>
      r.path === '/me/game'
        ? { status: 200, body: current({ bot: VERA, opponent: { name: 'Vera · Level 5' } }) }
        : undefined,
    );
    renderApp('/lobby');

    const games = await screen.findByRole('heading', { name: 'Your current game' });
    const row = within(games.parentElement!).getByRole('link', { name: /Vera/ });
    expect(row).toHaveTextContent('vs Vera · Level 5 (≈1650)');
    expect(within(row).getByRole('img', { name: 'Computer' })).toHaveAttribute(
      'data-avatar',
      'vera',
    );
  });

  it('a game against a person: Continue too (every game in progress, #163), but no computer icon', async () => {
    backend((r) =>
      r.path === '/me/game'
        ? { status: 200, body: current({ bot: null, opponent: { name: 'bob' } }) }
        : undefined,
    );
    renderApp('/lobby');

    const games = await screen.findByRole('heading', { name: 'Your current game' });
    const row = within(games.parentElement!).getByRole('link', { name: /bob/ });
    expect(row).toHaveTextContent('Continue →');
    expect(within(row).queryByRole('img', { name: 'Computer' })).not.toBeInTheDocument();
  });
});
