/**
 * A `DeviceEngine` for tests (GitHub issue #129): answers from a script, so no test loads
 * WebAssembly. Give it the result for each FEN (or one for all); it records every call.
 *
 *   const engine = new FakeDeviceEngine({ results: { [fen]: { depth: 12, lines: [...] } } });
 *   render(<Analysis loadEngine={async () => engine} />);
 *
 * `analyse` reports the result's lines through `onUpdate` once, then resolves, on the next
 * microtask. `hold: true` keeps searches running until `finishAll()` (to test cancelling).
 */
import { checkFen } from './uci.ts';
import {
  EngineUnavailableError,
  SearchCancelledError,
  type AnalyseOptions,
  type AnalysisResult,
  type DeviceEngine,
} from './types.ts';

type ScriptedResult = Omit<AnalysisResult, 'fen'>;

export interface FakeDeviceEngineOptions {
  results?: Record<string, ScriptedResult>;
  /** Used for a FEN that isn't in `results`. */
  fallback?: ScriptedResult;
  /** `init()` rejects with an `EngineUnavailableError` (to test the "unavailable" fallback). */
  failInit?: boolean;
  hold?: boolean;
}

interface Pending {
  fen: string;
  options: AnalyseOptions;
  finish: () => void;
  cancel: () => void;
}

export class FakeDeviceEngine implements DeviceEngine {
  readonly calls: { fen: string; options: AnalyseOptions }[] = [];
  initCount = 0;
  stopCount = 0;
  disposed = false;
  readonly #options: FakeDeviceEngineOptions;
  #pending: Pending[] = [];

  constructor(options: FakeDeviceEngineOptions = {}) {
    this.#options = options;
  }

  async init(): Promise<void> {
    this.initCount += 1;
    if (this.#options.failInit)
      throw new EngineUnavailableError('Fake: the engine failed to start');
  }

  analyse(fen: string, options: AnalyseOptions = {}): Promise<AnalysisResult> {
    if (this.disposed) return Promise.reject(new EngineUnavailableError('Fake: disposed'));
    try {
      checkFen(fen);
    } catch (error) {
      return Promise.reject(error as Error);
    }
    this.calls.push({ fen, options });
    const scripted = this.#options.results?.[fen] ??
      this.#options.fallback ?? { depth: 1, lines: [] };
    const result: AnalysisResult = { fen, ...scripted };

    return new Promise((resolve, reject) => {
      const pending: Pending = {
        fen,
        options,
        finish: () => {
          this.#remove(pending);
          options.onUpdate?.({ fen, depth: result.depth, lines: result.lines });
          resolve(result);
        },
        cancel: () => {
          this.#remove(pending);
          reject(new SearchCancelledError());
        },
      };
      if (options.signal?.aborted) return pending.cancel();
      options.signal?.addEventListener('abort', () => pending.cancel(), { once: true });
      this.#pending.push(pending);
      if (!this.#options.hold) queueMicrotask(() => pending.finish());
    });
  }

  /** Searches still running (with `hold: true`). */
  get running(): string[] {
    return this.#pending.map((pending) => pending.fen);
  }

  /** Finishes every held search with its scripted result. */
  finishAll(): void {
    for (const pending of [...this.#pending]) pending.finish();
  }

  stop(): void {
    this.stopCount += 1;
    for (const pending of [...this.#pending]) pending.cancel();
  }

  dispose(): void {
    this.stop();
    this.disposed = true;
  }

  #remove(pending: Pending): void {
    this.#pending = this.#pending.filter((other) => other !== pending);
  }
}
