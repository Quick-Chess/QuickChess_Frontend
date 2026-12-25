/**
 * The analysis screen (#130) with the fake engine: progress and partial results, Stop and
 * Continue, the graph and the keys moving through the game, the cache on reopening, a deeper
 * run, the fallback when the engine can't run, and the entry from the replay.
 */
import { act, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { positionsOf, type PastGame, type PlayedMove } from '../../../entities/game/index.ts';
import {
  ALICE_USER,
  fakeBackend,
  renderApp,
  useFakeWebSocket,
  type FakeResponse,
} from '../../../test/helpers.tsx';
import { FakeDeviceEngine } from '../engine/FakeDeviceEngine.ts';
import { resetEngineReport } from '../engine/loadDeviceEngine.ts';
import type { AnalysisResult } from '../engine/types.ts';
import { createMemoryCache, type AnalysisCache } from '../model/analysisCache.ts';
import { setAnalysisServices } from '../model/services.ts';

const move = (color: 'white' | 'black', from: string, to: string, san: string): PlayedMove => ({
  color,
  from,
  to,
  san,
  clockMsLeft: 600_000,
});

/** 1. f3 e5 2. g4 Qh4#. */
const GAME: PastGame = {
  gameId: 'Fool1234',
  hintPlies: [],
  bot: null,
  takebacks: 0,
  assisted: false,
  hintsUsed: 0,
  white: { name: 'alice' },
  black: { name: 'bob' },
  yourColor: 'white',
  result: { winner: 'black', reason: 'checkmate' },
  outcome: 'loss',
  timeControl: { initialMs: 600_000, incrementMs: 0 },
  finalClock: { whiteMs: 590_000, blackMs: 590_000 },
  finalFen: 'rnb1kbnr/pppp1ppp/8/4p3/6Pq/5P2/PPPPP2P/RNBQKBNR w KQkq - 1 3',
  movesPlayed: 4,
  moves: [
    move('white', 'f2', 'f3', 'f3'),
    move('black', 'e7', 'e5', 'e5'),
    move('white', 'g2', 'g4', 'g4'),
    move('black', 'd8', 'h4', 'Qh4#'),
  ],
  rematchOf: null,
  createdAt: '2026-12-01T09:50:00.000Z',
  startedAt: '2026-12-01T09:51:00.000Z',
  endedAt: '2026-12-01T10:00:00.000Z',
};
const POSITIONS = positionsOf(GAME.moves, GAME.finalFen);
const line = (evalCp: number | undefined, pv: string[], multiPv = 1, mate?: number) => ({
  multiPv,
  depth: 14,
  ...(mate !== undefined ? { mate } : { evalCp }),
  pv,
});
/** The engine's answers for the four positions before the mate (the mate needs no engine). */
const RESULTS: Record<string, Omit<AnalysisResult, 'fen'>> = {
  [POSITIONS[0]]: {
    depth: 14,
    bestMove: 'e2e4',
    lines: [line(20, ['e2e4', 'e7e5']), line(15, ['d2d4'], 2), line(10, ['g1f3'], 3)],
  },
  [POSITIONS[1]]: { depth: 14, bestMove: 'e7e5', lines: [line(-60, ['e7e5', 'g2g4'])] },
  [POSITIONS[2]]: { depth: 14, bestMove: 'b1c3', lines: [line(-70, ['b1c3', 'd7d5'])] },
  [POSITIONS[3]]: { depth: 14, bestMove: 'd8h4', lines: [line(undefined, ['d8h4'], 1, -1)] },
};

let engines: FakeDeviceEngine[];
let cache: AnalysisCache;

function withEngine(options: { hold?: boolean; failInit?: boolean } = {}) {
  setAnalysisServices({
    loadEngine: async () => {
      const engine = new FakeDeviceEngine({ results: RESULTS, ...options });
      engines.push(engine);
      await engine.init();
      return engine;
    },
    cache,
    device: { hardwareConcurrency: 8, deviceMemory: 8 },
    getBattery: async () => ({ charging: true, level: 1 }),
  });
}

function backend(answer: () => FakeResponse = () => ({ status: 200, body: GAME })) {
  return fakeBackend((request) => {
    if (request.path === '/me') return { status: 200, body: { user: ALICE_USER } };
    if (request.path === `/me/past-games/${GAME.gameId}`) return answer();
    return undefined;
  });
}

const openAnalysis = () => renderApp(`/past-games/${GAME.gameId}/analysis`);
const engine = () => engines[engines.length - 1];

/** Lets the held search finish, then waits for the next one (or none). */
async function finishOne() {
  await waitFor(() => expect(engine()?.running).toHaveLength(1));
  act(() => engine().finishAll());
}

const verdict = () =>
  screen.getByText(/^(Start position|\d+\. )/).closest('[aria-live]') as HTMLElement;

beforeEach(() => {
  useFakeWebSocket();
  vi.stubGlobal('scrollTo', vi.fn());
  engines = [];
  cache = createMemoryCache();
  backend();
});

afterEach(() => {
  setAnalysisServices(undefined);
  resetEngineReport();
});

describe('analysing a game', () => {
  it('shows progress, then each move as soon as its positions are done', async () => {
    withEngine({ hold: true });
    openAnalysis();

    expect(
      await screen.findByText('Analysing move 1 of 4', {}, { timeout: 5_000 }),
    ).toBeInTheDocument();
    await finishOne();
    await finishOne();

    // f3 is reviewed (both its positions are known); the rest isn't yet.
    expect(
      await screen.findByRole('button', { name: 'Move 1: White f3, Inaccuracy' }),
    ).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Move 2: Black e5' })).toBeInTheDocument();
    expect(screen.getByText('Analysing move 2 of 4')).toBeInTheDocument();
    expect(screen.getByRole('progressbar', { name: 'Analysis progress' })).toHaveAttribute(
      'value',
      '3', // the start, f3 and the final checkmate (worked out without the engine)
    );
  });

  it('when done: classifications, accuracy, key moments, and the opening lines asked for', async () => {
    withEngine();
    openAnalysis();

    expect(
      await screen.findByText(/Analysed: depth 14 or 0.3 s per move/, {}, { timeout: 5_000 }),
    ).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Move 3: White g4, Blunder' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Move 4: Black Qh4#, Best' })).toBeInTheDocument();
    expect(
      within(screen.getByRole('region', { name: "bob's accuracy" })).getByText('100.0%'),
    ).toBeInTheDocument();
    const alice = within(screen.getByRole('region', { name: "alice's accuracy" }));
    expect(alice.getByText(/Blunders/).nextElementSibling).toHaveTextContent('1');
    expect(alice.getByText(/Inaccuracies/).nextElementSibling).toHaveTextContent('1');
    expect(
      screen.getByRole('button', {
        name: /Move 3, White g4: blunder, 44% winning chances lost \(best was Nc3\)/,
      }),
    ).toBeInTheDocument();
    // The engine was asked for the four positions; the checkmate was worked out without it.
    expect(engine().calls.map((call) => call.options.multiPv)).toEqual([3, 3, 3, 3]);
    expect(engine().calls[0].options).toMatchObject({ depth: 14, movetimeMs: 300 });
    expect(screen.getByText(/Analysis by Stockfish on your device/)).toBeInTheDocument();
  });

  it('Stop keeps what is done; Continue carries on from there', async () => {
    withEngine({ hold: true });
    openAnalysis();
    const user = userEvent.setup();
    await finishOne();

    await user.click(await screen.findByRole('button', { name: 'Stop' }));

    expect(screen.getByText('Stopped: 2 of 5 positions analysed')).toBeInTheDocument();
    expect(engine().running).toEqual([]);
    await user.click(screen.getByRole('button', { name: 'Continue' }));
    await finishOne();
    expect(engine().calls.map((call) => call.fen)).toEqual([
      POSITIONS[0],
      POSITIONS[1],
      POSITIONS[1],
    ]);
  });
});

describe('moving through the game', () => {
  async function analysed() {
    withEngine();
    openAnalysis();
    await screen.findByText(/Analysed:/, {}, { timeout: 5_000 });
  }

  it('opens on the final position; ← steps back and the verdict says what the move was', async () => {
    await analysed();
    const user = userEvent.setup();
    expect(verdict()).toHaveTextContent('4. Qh4#');

    await user.keyboard('{ArrowLeft}');

    expect(verdict()).toHaveTextContent('3. g4 ?? Blunder');
    expect(verdict()).toHaveTextContent('Best was Nc3.');
    expect(screen.getByRole('button', { name: 'Move 3: White g4, Blunder' })).toHaveAttribute(
      'aria-current',
      'step',
    );
  });

  it('a click on the graph opens that position', async () => {
    await analysed();
    const user = userEvent.setup();
    const graph = screen.getByRole('img', { name: /Evaluation graph/ });

    await user.click(graph.querySelector('rect[data-ply="1"]')!);

    expect(verdict()).toHaveTextContent('1. f3 ?! Inaccuracy');
    expect(graph).toHaveAccessibleDescription(/Move 3, White g4: blunder/);
  });

  it('a key moment opens its position', async () => {
    await analysed();
    const user = userEvent.setup();

    await user.click(screen.getByRole('button', { name: /Move 3, White g4: blunder/ }));

    expect(verdict()).toHaveTextContent('3. g4');
    expect(
      screen.getByRole('img', {
        name: /Evaluation: White is better by 0.6 pawns|Evaluation: Black mates in 1/,
      }),
    ).toBeInTheDocument();
  });
});

describe('the cache and a deeper run', () => {
  it('reopening is instant: from the device, without asking the engine', async () => {
    withEngine();
    const first = openAnalysis();
    await screen.findByText(/Analysed:/, {}, { timeout: 5_000 });
    first.unmount();

    openAnalysis();

    expect(
      await screen.findByText(/saved on this device/, {}, { timeout: 5_000 }),
    ).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Move 3: White g4, Blunder' })).toBeInTheDocument();
    expect(engines.at(-1)?.calls ?? []).toEqual([]);
  });

  it('Re-analyse deeper runs everything again at depth 18, 1 s a move', async () => {
    withEngine();
    openAnalysis();
    const user = userEvent.setup();
    await screen.findByText(/Analysed: depth 14/, {}, { timeout: 5_000 });

    await user.click(screen.getByRole('button', { name: 'Re-analyse deeper' }));

    expect(await screen.findByText(/Analysed: depth 18 or 1 s per move/)).toBeInTheDocument();
    expect(
      engine()
        .calls.slice(4)
        .map((call) => call.options.depth),
    ).toEqual([18, 18, 18, 18]);
    expect(screen.queryByRole('button', { name: 'Re-analyse deeper' })).not.toBeInTheDocument();
  });
});

describe('when it can’t run', () => {
  it("the engine can't start: a calm note, logged once", async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    withEngine({ failInit: true });
    openAnalysis();

    expect(
      await screen.findByText("Analysis isn't available on this device.", {}, { timeout: 5_000 }),
    ).toBeInTheDocument();
    expect(screen.getByRole('link', { name: '← Back to the game' })).toHaveAttribute(
      'href',
      `/past-games/${GAME.gameId}`,
    );
    expect(warn).toHaveBeenCalledTimes(1);
    warn.mockRestore();
  });

  it('a game not saved yet (just finished): asked again, then opened', async () => {
    let asked = 0;
    backend(() =>
      ++asked === 1
        ? { status: 404, body: { error: { code: 'GAME_NOT_FOUND', message: 'Not found' } } }
        : { status: 200, body: GAME },
    );
    withEngine();
    openAnalysis();

    expect(await screen.findByText(/Analysed:/, {}, { timeout: 5_000 })).toBeInTheDocument();
    expect(asked).toBe(2);
  });
});

describe('the way in', () => {
  it('the replay of a past game has "Analyse this game"', async () => {
    withEngine();
    renderApp(`/past-games/${GAME.gameId}`);
    const user = userEvent.setup();

    await user.click(await screen.findByRole('link', { name: 'Analyse this game' }));

    expect(
      await screen.findByRole('heading', { name: 'Analysis' }, { timeout: 5_000 }),
    ).toBeInTheDocument();
  });
});
