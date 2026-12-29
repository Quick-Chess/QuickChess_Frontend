/**
 * The Spectate list (#203, Quick-Chess/QuickChess_Backend#243): the lobby's card, the tiles, the
 * "Hide waiting games" switch (on by default, remembered), the refresh, the empty and error
 * states, and Spectate opening the game as a spectator with no question first.
 */
import { act, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  ALICE,
  ALICE_USER,
  BOB,
  errorBody,
  fakeBackend,
  lastSocket,
  renderApp,
  sampleGame,
  useFakeWebSocket,
  type FakeResponse,
  type SentRequest,
} from '../../test/helpers.tsx';
import type { SpectateTile } from '../../entities/game/index.ts';
import { HIDE_WAITING_KEY } from './model/hideWaiting.ts';

beforeEach(() => {
  useFakeWebSocket();
  localStorage.clear();
});
afterEach(() => {
  vi.useRealTimers();
});

const tile = (overrides: Partial<SpectateTile> = {}): SpectateTile => ({
  gameId: 'Play2345',
  status: 'active',
  white: { name: 'alice' },
  black: { name: 'bob' },
  bot: null,
  timeControl: { initialMs: 600_000, incrementMs: 0 },
  moves: 12,
  spectators: 3,
  createdAt: '2026-12-28T10:00:00.000Z',
  startedAt: '2026-12-28T10:00:05.000Z',
  ...overrides,
});

const BOT_TILE = tile({
  gameId: 'BotG2345',
  black: null,
  bot: { color: 'black', name: 'Pip', level: 1, elo: null, characterId: 'pip' },
  moves: 4,
  spectators: 0,
});
const WAITING_TILE = tile({
  gameId: 'Wait2345',
  status: 'waiting',
  white: null,
  black: { name: 'dave' },
  moves: 0,
  spectators: 1,
  startedAt: null,
});

/** carol is signed in; the list answers `games` (by `waiting`), `extra` the rest. */
function backend(
  games: (waiting: boolean) => SpectateTile[] = () => [tile()],
  extra: (request: SentRequest) => FakeResponse | undefined = () => undefined,
) {
  return fakeBackend((request) => {
    const answer = extra(request);
    if (answer) return answer;
    if (request.path === '/me') return { status: 200, body: { user: ALICE_USER } };
    if (request.path === '/me/game') return { status: 200, body: null };
    if (request.path.startsWith('/games/spectate')) {
      const waiting = request.path.includes('waiting=true');
      return { status: 200, body: { games: games(waiting) } };
    }
    return undefined;
  });
}

const listRequests = (requests: SentRequest[]) =>
  requests.filter((r) => r.path.startsWith('/games/spectate')).map((r) => r.path);

describe('the lobby’s Spectate card', () => {
  it('opens the list', async () => {
    backend();
    const user = userEvent.setup();
    renderApp('/lobby');

    await user.click(await screen.findByRole('link', { name: 'Spectate' }));

    expect(await screen.findByRole('heading', { name: 'Spectate' })).toBeInTheDocument();
  });
});

describe('the list', () => {
  it('tiles: the players, the time, the moves, how many watch, a Spectate button', async () => {
    backend();
    renderApp('/spectate');

    const card = await screen.findByRole('article', { name: 'Game Play2345' });
    expect(card).toHaveTextContent('alice');
    expect(card).toHaveTextContent('bob');
    expect(card).toHaveTextContent('10+0 · 12 moves · 3 watching');
    expect(within(card).getByRole('link', { name: 'Spectate game Play2345' })).toHaveAttribute(
      'href',
      '/game/Play2345',
    );
  });

  it('a game against the computer says "vs computer", with its name and level', async () => {
    backend(() => [BOT_TILE]);
    renderApp('/spectate');

    const card = await screen.findByRole('article', { name: 'Game BotG2345' });
    expect(card).toHaveTextContent('vs computer');
    expect(card).toHaveTextContent('alice');
  });

  it('nothing to watch → "No games to watch right now."', async () => {
    backend(() => []);
    renderApp('/spectate');

    expect(await screen.findByText('No games to watch right now.')).toBeInTheDocument();
  });

  it('the list can’t be read → the message', async () => {
    fakeBackend((request) => {
      if (request.path === '/me') return { status: 200, body: { user: ALICE_USER } };
      if (request.path.startsWith('/games/spectate')) {
        return { status: 500, body: errorBody('INTERNAL_ERROR', 'Something went wrong') };
      }
      return undefined;
    });
    renderApp('/spectate');

    expect(await screen.findByRole('alert')).toBeInTheDocument();
  });
});

describe('Hide waiting games', () => {
  it('on by default: the list is asked without the waiting games', async () => {
    const requests = backend((waiting) => (waiting ? [tile(), WAITING_TILE] : [tile()]));
    renderApp('/spectate');

    await screen.findByRole('article', { name: 'Game Play2345' });
    expect(screen.getByRole('switch', { name: 'Hide waiting games' })).toHaveAttribute(
      'aria-checked',
      'true',
    );
    expect(listRequests(requests)).toEqual(['/games/spectate?waiting=false']);
    expect(screen.queryByRole('article', { name: 'Game Wait2345' })).not.toBeInTheDocument();
  });

  it('turned off: the waiting games appear ("Waiting for an opponent"), and it is remembered', async () => {
    backend((waiting) => (waiting ? [tile(), WAITING_TILE] : [tile()]));
    const user = userEvent.setup();
    renderApp('/spectate');
    await screen.findByRole('article', { name: 'Game Play2345' });

    await user.click(screen.getByRole('switch', { name: 'Hide waiting games' }));

    const card = await screen.findByRole('article', { name: 'Game Wait2345' });
    expect(card).toHaveTextContent('Waiting for an opponent');
    expect(card).toHaveTextContent('dave');
    expect(localStorage.getItem(HIDE_WAITING_KEY)).toBe('false');
  });

  it('remembered off on this device → asked with the waiting games', async () => {
    localStorage.setItem(HIDE_WAITING_KEY, 'false');
    const requests = backend();
    renderApp('/spectate');

    await screen.findByRole('article', { name: 'Game Play2345' });
    expect(screen.getByRole('switch', { name: 'Hide waiting games' })).toHaveAttribute(
      'aria-checked',
      'false',
    );
    expect(listRequests(requests)).toEqual(['/games/spectate?waiting=true']);
  });
});

describe('refreshing', () => {
  it('asked again every 10 s; a game that started meanwhile appears', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    let calls = 0;
    const requests = backend(() => {
      calls++;
      return calls === 1 ? [tile()] : [tile(), tile({ gameId: 'Next2345', moves: 0 })];
    });
    renderApp('/spectate');
    await screen.findByRole('article', { name: 'Game Play2345' });
    expect(screen.queryByRole('article', { name: 'Game Next2345' })).not.toBeInTheDocument();

    await act(async () => {
      await vi.advanceTimersByTimeAsync(10_000);
    });

    expect(await screen.findByRole('article', { name: 'Game Next2345' })).toBeInTheDocument();
    expect(listRequests(requests).length).toBeGreaterThanOrEqual(2);
  });

  it('asked again when the tab is shown again', async () => {
    const requests = backend();
    renderApp('/spectate');
    await screen.findByRole('article', { name: 'Game Play2345' });
    const before = listRequests(requests).length;

    act(() => {
      window.dispatchEvent(new Event('visibilitychange'));
      window.dispatchEvent(new Event('focus'));
    });

    await waitFor(() => expect(listRequests(requests).length).toBeGreaterThan(before));
  });
});

describe('Spectate', () => {
  it('a game being played → watching at once: no "Watch this game?", the offer answered with watch', async () => {
    backend(undefined, (request) =>
      request.method === 'GET' && request.path === '/games/Play2345'
        ? {
            status: 200,
            body: {
              ...sampleGame({ gameId: 'Play2345', visibility: 'public', black: BOB }),
              role: 'spectator',
              yourColor: null,
            },
          }
        : undefined,
    );
    const user = userEvent.setup();
    renderApp('/spectate');

    await user.click(await screen.findByRole('link', { name: 'Spectate game Play2345' }));

    await waitFor(() => expect(lastSocket().url).toContain('Play2345'));
    expect(screen.queryByRole('heading', { name: 'Watch this game?' })).not.toBeInTheDocument();
    const socket = lastSocket();
    act(() => socket.open());
    act(() => socket.receive({ type: 'authenticated', player: ALICE }));
    act(() => socket.receive({ type: 'seat_taken' }));
    await waitFor(() => expect(socket.sent).toEqual([{ type: 'watch' }]));
  });

  it('a waiting game → watching it, never joining (no Join or watch choice)', async () => {
    localStorage.setItem(HIDE_WAITING_KEY, 'false');
    backend(
      () => [WAITING_TILE],
      (request) =>
        request.method === 'GET' && request.path === '/games/Wait2345'
          ? {
              status: 200,
              body: {
                role: 'visitor',
                gameId: 'Wait2345',
                status: 'waiting',
                visibility: 'public',
                creator: { name: 'dave' },
                creatorColor: 'black',
                timeControl: { initialMs: 600_000, incrementMs: 0 },
                canJoin: true,
                canWatch: true,
              },
            }
          : undefined,
    );
    const user = userEvent.setup();
    renderApp('/spectate');

    await user.click(await screen.findByRole('link', { name: 'Spectate game Wait2345' }));

    await waitFor(() => expect(lastSocket().url).toContain('Wait2345'));
    expect(screen.queryByRole('button', { name: 'Join as player' })).not.toBeInTheDocument();
    const socket = lastSocket();
    act(() => socket.open());
    act(() => socket.receive({ type: 'authenticated', player: ALICE }));
    act(() => socket.receive({ type: 'seat_available', canWatch: true }));
    await waitFor(() => expect(socket.sent).toEqual([{ type: 'watch' }]));
  });

  it('the game ended meanwhile (404) → "Game not found", as for any finished game', async () => {
    backend(undefined, (request) =>
      request.path === '/games/Play2345' || request.path === '/me/past-games/Play2345'
        ? { status: 404, body: errorBody('GAME_NOT_FOUND', 'Game not found') }
        : undefined,
    );
    const user = userEvent.setup();
    renderApp('/spectate');

    await user.click(await screen.findByRole('link', { name: 'Spectate game Play2345' }));

    expect(await screen.findByText('Game not found. Try refreshing the page.')).toBeInTheDocument();
  });

  it('opening the game’s link directly watches it at once too (#208)', async () => {
    backend(undefined, (request) =>
      request.method === 'GET' && request.path === '/games/Play2345'
        ? {
            status: 200,
            body: {
              ...sampleGame({ gameId: 'Play2345', visibility: 'public', black: BOB }),
              role: 'spectator',
              yourColor: null,
            },
          }
        : undefined,
    );
    renderApp('/game/Play2345');

    await waitFor(() => expect(lastSocket().url).toContain('Play2345'));
    expect(screen.queryByRole('heading', { name: 'Watch this game?' })).not.toBeInTheDocument();
  });
});
