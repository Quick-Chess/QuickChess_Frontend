/**
 * #182 (Quick-Chess/QuickChess_Backend#202): a public game's replay (/games/:id/replay) and a
 * player's profile (/players/:username).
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
import type { PlayerProfile, PublicGame, PublicGameSummary } from '../../../entities/game/index.ts';

beforeEach(() => {
  useFakeWebSocket();
});

/** alice signed in; `extra` answers what a test is about. */
function backend(extra: (request: SentRequest) => FakeResponse | undefined) {
  return fakeBackend((request) => {
    const answer = extra(request);
    if (answer) return answer;
    if (request.path === '/me') return { status: 200, body: { user: ALICE_USER } };
    if (request.path === '/me/game') return { status: 200, body: null };
    return undefined;
  });
}

const E4 = { color: 'white', from: 'e2', to: 'e4', san: 'e4', clockMsLeft: 600_000 } as const;
const E5 = { color: 'black', from: 'e7', to: 'e5', san: 'e5', clockMsLeft: 598_000 } as const;

const publicGame = (overrides: Partial<PublicGame> = {}): PublicGame => ({
  gameId: 'Pubg2345',
  visibility: 'public',
  white: { name: 'carol', profile: 'carol' },
  black: { name: 'dave', profile: 'dave' },
  result: { winner: 'white', reason: 'resignation' },
  timeControl: { initialMs: 600_000, incrementMs: 0 },
  finalClock: { whiteMs: 600_000, blackMs: 598_000 },
  finalFen: 'rnbqkbnr/pppp1ppp/8/4p3/4P3/8/PPPP1PPP/RNBQKBNR w KQkq - 0 2',
  movesPlayed: 2,
  moves: [E4, E5],
  bot: null,
  assisted: false,
  takebacks: 0,
  hintsUsed: 0,
  youPlayed: false,
  startedAt: '2026-12-01T09:50:00.000Z',
  endedAt: '2026-12-01T10:00:00.000Z',
  ...overrides,
});

const replayOf = (game: PublicGame) => (r: SentRequest) =>
  r.path === `/public-games/${game.gameId}` ? { status: 200, body: game } : undefined;

describe('the public replay', () => {
  it('the board and moves to step through, both players linking to their profiles, the result; no analysis', async () => {
    backend(replayOf(publicGame()));
    const user = userEvent.setup();
    renderApp('/games/Pubg2345/replay');

    expect(await screen.findByRole('heading', { name: 'carol vs dave' })).toBeInTheDocument();
    expect(document.title).toBe('carol vs dave · QuickChess');
    for (const name of ['carol', 'dave']) {
      for (const link of screen.getAllByRole('link', { name })) {
        expect(link).toHaveAttribute('href', `/players/${name}`);
      }
    }
    expect(screen.getByText('White won')).toBeInTheDocument();
    expect(screen.getByText('Black resigned.')).toBeInTheDocument();
    expect(screen.getByText(/· 2 moves ·/)).toBeInTheDocument();
    expect(screen.getByText('Spectators On').parentElement).toHaveTextContent(
      'Spectators On · on both players’ profiles',
    );

    // Stepping: buttons and keys.
    expect(screen.getByText('Move 2 of 2')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Previous move' }));
    expect(screen.getByText('Move 1 of 2')).toBeInTheDocument();
    await user.keyboard('{Home}');
    expect(screen.getByText('Start')).toBeInTheDocument();

    // Never the analysis or a PGN for someone who didn't play.
    expect(screen.queryByRole('link', { name: /Analyse/ })).not.toBeInTheDocument();
    expect(screen.queryByText(/PGN/)).not.toBeInTheDocument();
  });

  it('a swipe on the board steps: left → next move, right → previous; a short or upward one does nothing', async () => {
    backend(replayOf(publicGame()));
    renderApp('/games/Pubg2345/replay');
    const board = await screen.findByTestId('replay-board');
    const swipe = (fromX: number, toX: number, toY = 100) => {
      fireEvent.touchStart(board, { touches: [{ clientX: fromX, clientY: 100 }] });
      fireEvent.touchEnd(board, { changedTouches: [{ clientX: toX, clientY: toY }] });
    };

    swipe(200, 100); // right to left past the end: stays on the last move
    expect(screen.getByText('Move 2 of 2')).toBeInTheDocument();
    swipe(100, 200);
    expect(screen.getByText('Move 1 of 2')).toBeInTheDocument();
    swipe(100, 120); // too short
    swipe(100, 160, 300); // more down than across
    expect(screen.getByText('Move 1 of 2')).toBeInTheDocument();
    swipe(200, 100);
    expect(screen.getByText('Move 2 of 2')).toBeInTheDocument();
  });

  it('the computer and an account that is gone are plain names, not links; assisted shows', async () => {
    backend(
      replayOf(
        publicGame({
          white: { name: 'Vera', profile: null },
          black: { name: 'erin', profile: null },
          bot: { color: 'white', name: 'Vera', level: 3, elo: 1200, characterId: null },
          assisted: true,
          takebacks: 1,
        }),
      ),
    );
    renderApp('/games/Pubg2345/replay');

    const heading = await screen.findByRole('heading', { level: 1 });
    expect(within(heading).queryByRole('link')).not.toBeInTheDocument();
    expect(heading).toHaveTextContent(/erin/);
    expect(screen.queryByRole('link', { name: 'erin' })).not.toBeInTheDocument();
    expect(screen.getByText('Assisted')).toBeInTheDocument();
    expect(screen.getByText('Spectators On').parentElement).toHaveTextContent(
      'Spectators On · on your profile',
    );
  });

  it('a game you played (youPlayed) → your own Past games page, which has the analysis', async () => {
    const game = publicGame({ youPlayed: true, visibility: 'private' });
    const { router } = (backend(replayOf(game)), renderApp('/games/Pubg2345/replay'));

    await waitFor(() => expect(router.state.location.pathname).toBe('/past-games/Pubg2345'));
  });

  it('a 404 is asked once more (a game saved a moment ago), then "This game isn’t available"', async () => {
    const requests = backend((r) =>
      r.path === '/public-games/Gone2345'
        ? { status: 404, body: errorBody('GAME_NOT_FOUND', 'Game not found') }
        : undefined,
    );
    renderApp('/games/Gone2345/replay');

    expect(
      await screen.findByText('This game isn’t available.', {}, { timeout: 3000 }),
    ).toBeInTheDocument();
    expect(requests.filter((r) => r.path === '/public-games/Gone2345')).toHaveLength(2);
    expect(screen.getByRole('link', { name: 'Back to lobby' })).toHaveAttribute('href', '/lobby');
  });

  it('saved by the second try → the replay', async () => {
    let asked = 0;
    backend((r) => {
      if (r.path !== '/public-games/Pubg2345') return undefined;
      asked += 1;
      return asked === 1
        ? { status: 404, body: errorBody('GAME_NOT_FOUND', 'Game not found') }
        : { status: 200, body: publicGame() };
    });
    renderApp('/games/Pubg2345/replay');

    expect(
      await screen.findByRole('heading', { name: 'carol vs dave' }, { timeout: 3000 }),
    ).toBeInTheDocument();
  });
});

const profile = (overrides: Partial<PlayerProfile> = {}): PlayerProfile => ({
  username: 'carol',
  joinedAt: '2026-03-15T10:00:00.000Z',
  stats: {
    human: { played: 8, wins: 5, losses: 2, draws: 1 },
    bot: { played: 0, wins: 0, losses: 0, draws: 0 },
  },
  ...overrides,
});

let next = 0;
const ALPHABET = 'abcdefghijkmnopqrstuvwxyz';
const row = (overrides: Partial<PublicGameSummary> = {}): PublicGameSummary => {
  const n = next++;
  return {
    gameId: `Row${ALPHABET[Math.floor(n / 25) % 25]}${ALPHABET[n % 25]}234`,
    color: 'white',
    opponent: { name: 'dave', profile: 'dave' },
    bot: null,
    result: { winner: 'white', reason: 'checkmate' },
    outcome: 'win',
    timeControl: { initialMs: 600_000, incrementMs: 0 },
    movesPlayed: 31,
    assisted: false,
    endedAt: '2026-12-01T10:00:00.000Z',
    ...overrides,
  };
};

/** GET /players/carol and its public games: `pages` by cursor (undefined: the first). */
function profileBackend(
  pages: Record<string, { games: PublicGameSummary[]; nextCursor: string | null }>,
  who = profile(),
) {
  return backend((r) => {
    if (r.path === '/players/carol') return { status: 200, body: who };
    if (r.path.startsWith('/players/carol/public-games?')) {
      const cursor = new URLSearchParams(r.path.split('?')[1]).get('cursor') ?? 'first';
      return { status: 200, body: pages[cursor] };
    }
    return undefined;
  });
}

describe('the profile', () => {
  it('the username, when they joined, both records with a win rate; the public games open their replays', async () => {
    const game = row({
      outcome: 'loss',
      color: 'black',
      result: { winner: 'white', reason: 'timeout' },
    });
    profileBackend({ first: { games: [game], nextCursor: null } });
    renderApp('/players/carol');

    expect(await screen.findByRole('heading', { name: 'carol' })).toBeInTheDocument();
    expect(document.title).toBe('carol · QuickChess');
    expect(screen.getByText(/Joined March 2026/)).toBeInTheDocument();
    const people = screen.getByText('Against people').parentElement!;
    expect(people).toHaveTextContent('8 games5 wins2 losses1 draw63% won');
    expect(screen.getByText('Against the computer').parentElement!).toHaveTextContent('— won');

    const link = await screen.findByRole('link', { name: /vs dave/ });
    expect(link).toHaveAttribute('href', `/games/${game.gameId}/replay`);
    expect(link).toHaveTextContent('Lost');
    expect(link).toHaveTextContent('Black ran out of time.');
    expect(link).toHaveTextContent('10 min');
    expect(within(link).getByLabelText('Played black')).toBeInTheDocument();
    expect(screen.queryByText(/This is your profile/)).not.toBeInTheDocument();
  });

  it('Load more asks for the next page with the cursor, and adds it; no button on the last page', async () => {
    const first = Array.from({ length: 20 }, () => row());
    const second = [row({ opponent: { name: 'zed', profile: 'zed' } })];
    const requests = profileBackend({
      first: { games: first, nextCursor: 'CURSOR1' },
      CURSOR1: { games: second, nextCursor: null },
    });
    const user = userEvent.setup();
    renderApp('/players/carol');

    expect(await screen.findAllByRole('link', { name: /vs dave/ })).toHaveLength(20);
    await user.click(screen.getByRole('button', { name: 'Load more' }));

    expect(await screen.findByRole('link', { name: /vs zed/ })).toBeInTheDocument();
    expect(screen.getAllByRole('link', { name: /vs (dave|zed)/ })).toHaveLength(21);
    expect(screen.queryByRole('button', { name: 'Load more' })).not.toBeInTheDocument();
    const asked = requests
      .filter((r) => r.path.startsWith('/players/carol/public-games?'))
      .map((r) => r.path.split('?')[1]);
    expect(asked).toEqual(['limit=20', 'limit=20&cursor=CURSOR1']);
  });

  it('grey rows while the games load', async () => {
    let answer: (() => void) | undefined;
    fakeBackend((r) => {
      if (r.path === '/me') return { status: 200, body: { user: ALICE_USER } };
      if (r.path === '/players/carol') return { status: 200, body: profile() };
      return undefined;
    });
    // The games come later: a pending fetch.
    const original = globalThis.fetch;
    vi.stubGlobal('fetch', (url: string, init?: RequestInit) =>
      String(url).includes('/public-games')
        ? new Promise((resolve) => {
            answer = () =>
              resolve(
                new Response(JSON.stringify({ games: [], nextCursor: null }), { status: 200 }),
              );
          })
        : original(url, init),
    );
    renderApp('/players/carol');

    expect(await screen.findByRole('status', { name: 'Loading games' })).toBeInTheDocument();
    await act(async () => answer?.());
    expect(await screen.findByText('No public games yet.')).toBeInTheDocument();
    expect(screen.queryByRole('status', { name: 'Loading games' })).not.toBeInTheDocument();
  });

  it('counts of one are singular: 1 game, 1 win, 1 loss, 1 draw, 1 move (#190)', async () => {
    profileBackend(
      { first: { games: [row({ movesPlayed: 1 })], nextCursor: null } },
      profile({
        stats: {
          human: { played: 1, wins: 1, losses: 1, draws: 1 },
          bot: { played: 0, wins: 0, losses: 0, draws: 0 },
        },
      }),
    );
    renderApp('/players/carol');

    expect(await screen.findByText('Against people')).toBeInTheDocument();
    expect(screen.getByText('Against people').parentElement!).toHaveTextContent(
      '1 game1 win1 loss1 draw100% won',
    );
    expect(screen.getByText('Against the computer').parentElement!).toHaveTextContent(
      '0 games0 wins0 losses0 draws',
    );
    expect(await screen.findByRole('link', { name: /vs dave/ })).toHaveTextContent('1 move ·');
  });

  it('no public games → "No public games yet."', async () => {
    profileBackend({ first: { games: [], nextCursor: null } });
    renderApp('/players/carol');
    expect(await screen.findByText('No public games yet.')).toBeInTheDocument();
  });

  it('your own profile says only your public games are listed', async () => {
    fakeBackend((r) => {
      if (r.path === '/me') return { status: 200, body: { user: ALICE_USER } };
      if (r.path === '/players/ALICE') return { status: 200, body: profile({ username: 'alice' }) };
      if (r.path.startsWith('/players/alice/public-games'))
        return { status: 200, body: { games: [], nextCursor: null } };
      return undefined;
    });
    renderApp('/players/ALICE');
    expect(await screen.findByText(/This is your profile/)).toHaveTextContent(
      'Only your public games are listed here',
    );
  });

  it('unknown or banned (404) → "No player with this name."', async () => {
    backend((r) =>
      r.path === '/players/nobody'
        ? { status: 404, body: errorBody('PLAYER_NOT_FOUND', 'No player with this username') }
        : undefined,
    );
    renderApp('/players/nobody');
    expect(await screen.findByText('No player with this name.')).toBeInTheDocument();
  });
});

describe('links people share', () => {
  it.each(['/players/carol', '/games/Pubg2345/replay'])(
    'signed out, %s → log in → back to it',
    async (path) => {
      let signedIn = false;
      fakeBackend((r) => {
        if (r.method === 'POST' && r.path === '/api/auth/sign-in/username') {
          signedIn = true;
          return { status: 200, body: { redirect: false, user: ALICE_USER } };
        }
        if (r.path === '/me')
          return signedIn
            ? { status: 200, body: { user: ALICE_USER } }
            : { status: 401, body: errorBody('INVALID_TOKEN', 'Log in') };
        if (r.path === '/players/carol') return { status: 200, body: profile() };
        if (r.path.startsWith('/players/carol/public-games'))
          return { status: 200, body: { games: [], nextCursor: null } };
        return replayOf(publicGame())(r);
      });
      const user = userEvent.setup();
      const { router } = renderApp(path);

      await user.type(await screen.findByLabelText('Username or email'), 'alice');
      await user.type(screen.getByLabelText('Password'), 'correct horse');
      await user.click(screen.getByRole('button', { name: 'Log in' }));

      await waitFor(() => expect(router.state.location.pathname).toBe(path));
    },
  );
});
