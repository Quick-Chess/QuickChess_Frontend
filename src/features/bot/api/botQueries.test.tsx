/** The bot hooks on the fake backend (#58): the cached catalogue and starting a game. */
import { QueryClientProvider } from '@tanstack/react-query';
import { act, renderHook, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { gameInProgress, gameKeys } from '../../../entities/game/index.ts';
import { ApiError } from '../../../shared/api/ApiError.ts';
import { createQueryClient } from '../../../shared/api/queryClient.ts';
import { errorBody, fakeBackend, sampleGame } from '../../../test/helpers.tsx';
import { BOT_CATALOG_STALE_MS, useBotCatalog, useCreateBotGame } from '../index.ts';

const CATALOG = {
  enabled: true,
  engine: { name: 'Stockfish 17' },
  levels: [{ level: 1, name: 'Beginner', approxElo: 800, description: 'Learning the moves.' }],
  characters: [],
  custom: null,
  timeControls: [{ initialMs: 600_000, incrementMs: 0 }],
  hintsPerGame: 3,
};
const BOT = { color: 'black', name: 'Stockfish · Level 3', level: 3, elo: 1200 } as const;

function setUp() {
  const queryClient = createQueryClient();
  queryClient.setDefaultOptions({ queries: { retry: false } });
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
  );
  return { queryClient, wrapper };
}

beforeEach(() => vi.spyOn(console, 'error').mockImplementation(() => {}));
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('useBotCatalog', () => {
  it('fetched once and kept for 5 minutes: a second screen reuses it', async () => {
    const requests = fakeBackend((r) =>
      r.path === '/bots' ? { status: 200, body: CATALOG } : undefined,
    );
    const { wrapper } = setUp();
    const first = renderHook(() => useBotCatalog(), { wrapper });
    await waitFor(() => expect(first.result.current.data).toEqual(CATALOG));

    const second = renderHook(() => useBotCatalog(), { wrapper });
    expect(second.result.current.data).toEqual(CATALOG);
    expect(requests.filter((r) => r.path === '/bots')).toHaveLength(1);
    expect(BOT_CATALOG_STALE_MS).toBe(300_000);
  });

  it('a catalogue that does not match → an error (INVALID_RESPONSE), never the raw data', async () => {
    fakeBackend(() => ({ status: 200, body: { ...CATALOG, levels: 'eight' } }));
    const { wrapper } = setUp();
    const { result } = renderHook(() => useBotCatalog(), { wrapper });
    await waitFor(() => expect(result.current.isError).toBe(true));
    expect(result.current.error).toMatchObject({ code: 'INVALID_RESPONSE' });
    expect(result.current.data).toBeUndefined();
  });
});

describe('useCreateBotGame', () => {
  it("sends the strength and colour with 10+0; refreshes the lobby's current games", async () => {
    const requests = fakeBackend((r) =>
      r.method === 'POST' && r.path === '/games/bot'
        ? { status: 201, body: { ...sampleGame({ bot: BOT }), yourColor: 'white' } }
        : undefined,
    );
    const { queryClient, wrapper } = setUp();
    queryClient.setQueryData(gameKeys.current(), null);
    const { result } = renderHook(() => useCreateBotGame(), { wrapper });

    let game: unknown;
    await act(async () => {
      game = await result.current.mutateAsync({ level: 3, color: 'random' });
    });

    expect(requests.at(-1)?.body).toEqual({
      level: 3,
      color: 'random',
      timeControl: { initialMs: 600_000, incrementMs: 0 },
    });
    expect(game).toMatchObject({ yourColor: 'white', bot: BOT });
    expect(queryClient.getQueryState(gameKeys.current())?.isInvalidated).toBe(true);
  });

  it('a custom Elo with a think time is sent as it is (still 10+0)', async () => {
    const requests = fakeBackend(() => ({
      status: 201,
      body: { ...sampleGame({ bot: { ...BOT, level: null, elo: 2000 } }), yourColor: 'white' },
    }));
    const { wrapper } = setUp();
    const { result } = renderHook(() => useCreateBotGame(), { wrapper });
    await act(() => result.current.mutateAsync({ elo: 2000, thinkMs: 500, color: 'white' }));

    expect(requests.at(-1)?.body).toEqual({
      elo: 2000,
      thinkMs: 500,
      color: 'white',
      timeControl: { initialMs: 600_000, incrementMs: 0 },
    });
  });

  it('BOT_BUSY keeps the wait; GAME_IN_PROGRESS keeps your game to go to', async () => {
    let answer = 0;
    fakeBackend(() =>
      answer++ === 0
        ? { status: 503, body: errorBody('BOT_BUSY', 'Busy'), headers: { 'Retry-After': '30' } }
        : {
            status: 409,
            body: errorBody('GAME_IN_PROGRESS', 'Already', {
              gameId: 'Bot23456',
              status: 'active',
            }),
          },
    );
    const { queryClient, wrapper } = setUp();
    queryClient.setQueryData(gameKeys.current(), null);
    const { result } = renderHook(() => useCreateBotGame(), { wrapper });

    const busy = await result.current.mutateAsync({ level: 1, color: 'white' }).catch((e) => e);
    expect(busy).toBeInstanceOf(ApiError);
    expect((busy as ApiError).retryAfterSeconds).toBe(30);

    const limit = await result.current.mutateAsync({ level: 1, color: 'white' }).catch((e) => e);
    expect(gameInProgress(limit)).toEqual({ gameId: 'Bot23456', status: 'active' });
    // A refused start changes nothing: the lobby isn't refreshed.
    expect(queryClient.getQueryState(gameKeys.current())?.isInvalidated).toBe(false);
  });

  it('an answer where the computer plays your side is refused (one real player)', async () => {
    fakeBackend(() => ({
      status: 201,
      body: { ...sampleGame({ bot: { ...BOT, color: 'white' } }), yourColor: 'white' },
    }));
    const { wrapper } = setUp();
    const { result } = renderHook(() => useCreateBotGame(), { wrapper });
    const error = await result.current.mutateAsync({ level: 1, color: 'white' }).catch((e) => e);
    expect(error).toMatchObject({ code: 'INVALID_RESPONSE' });
  });
});
