/**
 * StockfishEngine (#129) against a scripted worker that speaks UCI the way the shipped engine
 * does: start-up, the queue (one search at a time), cancelling, the watchdog restarting a stuck
 * worker, and failing as "unavailable". No WebAssembly is loaded.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { StockfishEngine, type EngineWorker } from './StockfishEngine.ts';
import { EngineUnavailableError, InvalidFenError, SearchCancelledError } from './types.ts';

const WHITE_TO_MOVE = 'r1bqkbnr/pppp1ppp/2n5/4p3/4P3/5N2/PPPP1PPP/RNBQKB1R w KQkq - 2 3';
const BLACK_TO_MOVE = '4k3/8/8/8/8/8/8/R3K3 b - - 0 1';

interface Script {
  /** Answers `uci` and `isready`. */
  starts?: boolean;
  /** Answers `go` by itself (else the test calls `finish()`). */
  autoFinish?: boolean;
  /** Answers `stop` with a `bestmove`. */
  answersStop?: boolean;
  /** Says nothing after `go`. */
  silentSearch?: boolean;
}

class ScriptedWorker implements EngineWorker {
  sent: string[] = [];
  terminated = false;
  onmessage: ((event: MessageEvent) => void) | null = null;
  onerror: ((event: ErrorEvent) => void) | null = null;
  readonly #script: Required<Script>;
  #searching = false;

  constructor(script: Script) {
    this.#script = {
      starts: true,
      autoFinish: true,
      answersStop: true,
      silentSearch: false,
      ...script,
    };
  }

  postMessage(command: string): void {
    this.sent.push(command);
    const { starts, autoFinish, answersStop, silentSearch } = this.#script;
    if (command === 'uci' && starts) this.#later(['id name Stockfish 19 Lite WASM', 'uciok']);
    if (command === 'isready' && starts) this.#later(['readyok']);
    if (command.startsWith('go')) {
      this.#searching = true;
      if (autoFinish && !silentSearch) this.finish();
    }
    if (command === 'stop' && this.#searching && answersStop) {
      this.#searching = false;
      this.#later(['bestmove e2e4']);
    }
  }

  /** The engine's two depths and its move for the current search. */
  finish(bestMove = 'b1c3'): void {
    this.#searching = false;
    this.#later([
      'info string Network replica 1: Local memory.',
      'info depth 1 seldepth 5 multipv 1 score cp 12 nodes 82 pv d2d4',
      'info depth 2 seldepth 5 multipv 1 score cp -30 nodes 90 pv b1c3 g8f6',
      `bestmove ${bestMove}`,
    ]);
  }

  emit(line: string): void {
    this.onmessage?.(new MessageEvent('message', { data: line }));
  }

  terminate(): void {
    this.terminated = true;
  }

  #later(lines: string[]): void {
    queueMicrotask(() => {
      for (const line of lines) this.emit(line);
    });
  }
}

function setup(scripts: Script[] = [{}], options: { maxRestarts?: number } = {}) {
  const workers: ScriptedWorker[] = [];
  const createWorker = vi.fn(() => {
    const worker = new ScriptedWorker(scripts[Math.min(workers.length, scripts.length - 1)]);
    workers.push(worker);
    return worker;
  });
  const engine = new StockfishEngine({
    createWorker,
    initTimeoutMs: 1_000,
    silenceTimeoutMs: 2_000,
    stopTimeoutMs: 500,
    ...options,
  });
  return { engine, workers, createWorker, last: () => workers[workers.length - 1] };
}

/** Lets queued microtasks (the worker's answers) run. */
const settle = () => vi.advanceTimersByTimeAsync(0);

beforeEach(() => {
  vi.useFakeTimers();
});
afterEach(() => {
  vi.useRealTimers();
});

describe('starting', () => {
  it('uci → uciok, isready → readyok; once, however often init is called', async () => {
    const { engine, workers } = setup();

    const first = engine.init();
    expect(engine.init()).toBe(first);
    await first;

    expect(workers).toHaveLength(1);
    expect(workers[0].sent).toEqual(['uci', 'isready']);
  });

  it('no answer within the time limit: unavailable, and the worker is ended', async () => {
    const { engine, workers } = setup([{ starts: false }]);

    const init = engine.init();
    const failed = expect(init).rejects.toThrow(EngineUnavailableError);
    await vi.advanceTimersByTimeAsync(1_000);

    await failed;
    expect(workers[0].terminated).toBe(true);
  });

  it("a worker that can't be created (no file, no WebAssembly): unavailable", async () => {
    const engine = new StockfishEngine({
      createWorker: () => {
        throw new Error('blocked');
      },
    });

    await expect(engine.init()).rejects.toThrow(/couldn't be loaded: blocked/);
  });

  it('a worker error while starting: unavailable', async () => {
    const { engine, workers } = setup([{ starts: false }]);

    const init = engine.init();
    workers[0].onerror?.(new ErrorEvent('error'));

    await expect(init).rejects.toThrow('The engine failed to start');
    expect(workers[0].terminated).toBe(true);
  });

  it('after a failed start, a later init tries again with a new worker', async () => {
    const { engine, workers } = setup([{ starts: false }, {}]);
    const first = expect(engine.init()).rejects.toThrow(EngineUnavailableError);
    await vi.advanceTimersByTimeAsync(1_000);
    await first;

    await engine.init();

    expect(workers).toHaveLength(2);
  });

  it('closed while starting: init rejects instead of waiting for ever', async () => {
    const { engine } = setup([{ starts: false }]);

    const init = engine.init();
    engine.dispose();

    await expect(init).rejects.toThrow('The engine was closed');
  });

  it('every waiting search fails when the engine never starts', async () => {
    const { engine } = setup([{ starts: false }]);

    const searches = [engine.analyse(WHITE_TO_MOVE), engine.analyse(BLACK_TO_MOVE)].map((search) =>
      expect(search).rejects.toThrow(EngineUnavailableError),
    );
    await vi.advanceTimersByTimeAsync(1_000);

    await Promise.all(searches);
  });
});

describe('a search', () => {
  it('sends the position and the limits, streams each depth, and resolves with the move', async () => {
    const { engine, last } = setup();
    const onUpdate = vi.fn();

    const search = engine.analyse(WHITE_TO_MOVE, { depth: 12, movetimeMs: 800, onUpdate });
    await settle();
    const result = await search;

    expect(last().sent.slice(2)).toEqual([
      `position fen ${WHITE_TO_MOVE}`,
      'go depth 12 movetime 800',
    ]);
    expect(onUpdate.mock.calls.map(([update]) => update.depth)).toEqual([1, 2]);
    expect(result).toEqual({
      fen: WHITE_TO_MOVE,
      depth: 2,
      bestMove: 'b1c3',
      lines: [{ multiPv: 1, depth: 2, evalCp: -30, pv: ['b1c3', 'g8f6'] }],
    });
  });

  it("Black to move: evaluations from White's side", async () => {
    const { engine } = setup();

    const search = engine.analyse(BLACK_TO_MOVE);
    await settle();

    expect((await search).lines[0].evalCp).toBe(30);
  });

  it('neither depth nor time: the default depth', async () => {
    const { engine, last } = setup();

    const search = engine.analyse(WHITE_TO_MOVE);
    await settle();
    await search;

    expect(last().sent).toContain('go depth 16');
  });

  it('MultiPV is set only when it changes, and kept between 1 and 5', async () => {
    const { engine, last } = setup();

    for (const multiPv of [3, 3, 9, 1]) {
      const search = engine.analyse(WHITE_TO_MOVE, { multiPv });
      await settle();
      await search;
    }

    expect(last().sent.filter((command) => command.startsWith('setoption'))).toEqual([
      'setoption name MultiPV value 3',
      'setoption name MultiPV value 5',
      'setoption name MultiPV value 1',
    ]);
  });

  it('lines beyond the MultiPV asked for are ignored', async () => {
    const { engine, last } = setup([{ autoFinish: false }]);
    const search = engine.analyse(WHITE_TO_MOVE, { multiPv: 1 });
    await settle();

    last().emit('info depth 3 multipv 2 score cp 5 pv e2e4');
    last().finish();
    await settle();

    expect((await search).lines.map((line) => line.multiPv)).toEqual([1]);
  });

  it('a position chess.js refuses is never sent', async () => {
    const { engine, createWorker } = setup();

    await expect(engine.analyse(`${WHITE_TO_MOVE}\ngo infinite`)).rejects.toThrow(InvalidFenError);
    expect(createWorker).not.toHaveBeenCalled();
  });
});

describe('the queue: one search at a time', () => {
  it('the second position is sent only after the first one’s bestmove', async () => {
    const { engine, last } = setup([{ autoFinish: false }]);

    const first = engine.analyse(WHITE_TO_MOVE);
    const second = engine.analyse(BLACK_TO_MOVE);
    await settle();
    const positions = () => last().sent.filter((command) => command.startsWith('position'));
    expect(positions()).toEqual([`position fen ${WHITE_TO_MOVE}`]);

    last().finish('b1c3');
    await settle();
    expect(positions()).toHaveLength(2);
    last().finish('e8d7');
    await settle();

    expect((await first).bestMove).toBe('b1c3');
    expect((await second).bestMove).toBe('e8d7');
  });
});

describe('cancelling', () => {
  it('the running search: stop is sent, it rejects, and the next waits for the old bestmove', async () => {
    const { engine, last } = setup([{ autoFinish: false, answersStop: false }]);
    const controller = new AbortController();
    const onUpdate = vi.fn();
    const first = engine.analyse(WHITE_TO_MOVE, { signal: controller.signal });
    const second = engine.analyse(BLACK_TO_MOVE, { onUpdate });
    await settle();

    controller.abort();
    await expect(first).rejects.toThrow(SearchCancelledError);
    expect(last().sent.at(-1)).toBe('stop');

    // The stopped search's late lines must not count for the next position.
    last().emit('info depth 9 multipv 1 score cp 400 pv d2d4');
    expect(last().sent.filter((command) => command.startsWith('position'))).toHaveLength(1);
    last().emit('bestmove d2d4');
    await settle();
    expect(last().sent.at(-1)).toMatch(/^go/);
    last().finish();
    await settle();

    await second;
    expect(onUpdate.mock.calls.every(([update]) => update.fen === BLACK_TO_MOVE)).toBe(true);
    expect((await second).lines[0].evalCp).toBe(30);
  });

  it('a waiting search: removed from the queue, never sent', async () => {
    const { engine, last } = setup([{ autoFinish: false }]);
    const controller = new AbortController();
    const first = engine.analyse(WHITE_TO_MOVE);
    const second = engine.analyse(BLACK_TO_MOVE, { signal: controller.signal });
    await settle();

    controller.abort();
    await expect(second).rejects.toThrow(SearchCancelledError);
    last().finish();
    await settle();

    await first;
    expect(last().sent.join('\n')).not.toContain(BLACK_TO_MOVE);
  });

  it('cancelled while the engine is still starting: never sent', async () => {
    const { engine, last } = setup([{ starts: false }]);
    const controller = new AbortController();
    const first = engine.analyse(WHITE_TO_MOVE, { signal: controller.signal });
    const second = engine.analyse(BLACK_TO_MOVE);
    await settle();

    controller.abort();
    await expect(first).rejects.toThrow(SearchCancelledError);
    last().emit('uciok');
    last().emit('readyok');
    await settle();

    const sent = last().sent.join('\n');
    expect(sent).not.toContain(WHITE_TO_MOVE);
    expect(sent).toContain(`position fen ${BLACK_TO_MOVE}`);
    last().finish();
    await settle();
    await second;
  });

  it('an already aborted signal: rejected at once', async () => {
    const { engine } = setup();
    const controller = new AbortController();
    controller.abort();

    await expect(engine.analyse(WHITE_TO_MOVE, { signal: controller.signal })).rejects.toThrow(
      SearchCancelledError,
    );
  });

  it('stop(): the running search and every waiting one reject', async () => {
    const { engine } = setup([{ autoFinish: false }]);
    const searches = [engine.analyse(WHITE_TO_MOVE), engine.analyse(BLACK_TO_MOVE)];
    await settle();

    engine.stop();

    for (const search of searches) await expect(search).rejects.toThrow(SearchCancelledError);
  });

  it('dispose(): searches reject, the worker ends, and the engine refuses new work', async () => {
    const { engine, last } = setup([{ autoFinish: false }]);
    const search = engine.analyse(WHITE_TO_MOVE);
    await settle();

    engine.dispose();

    await expect(search).rejects.toThrow(SearchCancelledError);
    expect(last().terminated).toBe(true);
    await expect(engine.analyse(WHITE_TO_MOVE)).rejects.toThrow(EngineUnavailableError);
    await expect(engine.init()).rejects.toThrow(EngineUnavailableError);
  });
});

describe('the watchdog', () => {
  it('a silent search: a new worker, and the search runs again', async () => {
    const { engine, workers } = setup([{ silentSearch: true }, {}]);
    const search = engine.analyse(WHITE_TO_MOVE);
    await settle();

    await vi.advanceTimersByTimeAsync(2_000);

    expect(workers[0].terminated).toBe(true);
    expect(workers).toHaveLength(2);
    expect(workers[1].sent).toEqual([
      'uci',
      'isready',
      `position fen ${WHITE_TO_MOVE}`,
      'go depth 16',
    ]);
    expect((await search).bestMove).toBe('b1c3');
  });

  it('a timed search gets its time on top of the silence limit', async () => {
    const { engine, workers } = setup([{ silentSearch: true }, {}]);
    void engine.analyse(WHITE_TO_MOVE, { movetimeMs: 3_000 }).catch(() => {});
    await settle();

    await vi.advanceTimersByTimeAsync(4_999);
    expect(workers).toHaveLength(1);
    await vi.advanceTimersByTimeAsync(1);
    expect(workers).toHaveLength(2);
  });

  it('still silent after the restart: unavailable', async () => {
    const { engine, workers } = setup([{ silentSearch: true }]);
    const search = expect(engine.analyse(WHITE_TO_MOVE)).rejects.toThrow(
      'The engine stopped answering',
    );
    await settle();

    await vi.advanceTimersByTimeAsync(2_000);
    await vi.advanceTimersByTimeAsync(2_000);

    await search;
    expect(workers).toHaveLength(2);
    expect(workers.every((worker) => worker.terminated)).toBe(true);
  });

  it('answers keep it from firing', async () => {
    const { engine, workers, last } = setup([{ autoFinish: false }]);
    void engine.analyse(WHITE_TO_MOVE);
    await settle();

    for (let i = 1; i <= 5; i++) {
      await vi.advanceTimersByTimeAsync(1_500);
      last().emit(`info depth ${i} score cp 10 pv e2e4`);
    }

    expect(workers).toHaveLength(1);
  });

  it('no bestmove after stop: a new worker, and the next search runs', async () => {
    const { engine, workers } = setup([{ autoFinish: false, answersStop: false }, {}]);
    const controller = new AbortController();
    void engine.analyse(WHITE_TO_MOVE, { signal: controller.signal }).catch(() => {});
    const next = engine.analyse(BLACK_TO_MOVE);
    await settle();

    controller.abort();
    await vi.advanceTimersByTimeAsync(500);

    expect(workers[0].terminated).toBe(true);
    expect((await next).bestMove).toBe('b1c3');
    expect(workers[1].sent).toContain(`position fen ${BLACK_TO_MOVE}`);
  });

  it('a worker error during a search: restarted the same way', async () => {
    const { engine, workers } = setup([{ autoFinish: false }, {}]);
    const search = engine.analyse(WHITE_TO_MOVE);
    await settle();

    workers[0].onerror?.(new ErrorEvent('error'));
    await settle();

    expect(workers).toHaveLength(2);
    expect((await search).bestMove).toBe('b1c3');
  });
});
