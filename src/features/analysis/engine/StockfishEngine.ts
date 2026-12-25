/**
 * The real `DeviceEngine` (GitHub issue #129): Stockfish.js in a Web Worker, spoken to in UCI.
 * Loaded only through `loadDeviceEngine()` (a dynamic import), so none of this is in the main
 * bundle.
 *
 * - **One search at a time.** `analyse` calls wait in a queue. A stopped search is told `stop`, and
 *   the next one starts only after the engine's `bestmove` for it (UCI's rule), so a late answer
 *   is never taken for the next position's.
 * - **Watchdog.** No answer for `silenceTimeoutMs` during a search (or no `bestmove` within
 *   `stopTimeoutMs` after a stop): the worker is ended and a new one started, and the search runs
 *   again, at most `maxRestarts` times; then it fails with `EngineUnavailableError`.
 * - **Start-up.** `uci` → `uciok`, `isready` → `readyok` within `initTimeoutMs`, or
 *   `EngineUnavailableError`. A worker that can't be created (no WebAssembly, a missing file) fails
 *   the same way.
 */
import { checkFen, parseBestMove, parseInfoLine, sideToMove } from './uci.ts';
import {
  EngineUnavailableError,
  SearchCancelledError,
  type AnalyseOptions,
  type AnalysisLine,
  type AnalysisResult,
  type AnalysisUpdate,
  type DeviceEngine,
} from './types.ts';

/** The part of `Worker` the engine uses (a real Worker fits; tests pass a scripted one). */
export interface EngineWorker {
  postMessage(command: string): void;
  terminate(): void;
  onmessage: ((event: MessageEvent) => void) | null;
  onerror: ((event: ErrorEvent) => void) | null;
}

export interface StockfishEngineOptions {
  createWorker: () => EngineWorker;
  /** From creating the worker to `readyok`. */
  initTimeoutMs?: number;
  /** The longest gap between two answers during a search (a search with `movetimeMs` gets that much more). */
  silenceTimeoutMs?: number;
  /** From `stop` to the engine's `bestmove`. */
  stopTimeoutMs?: number;
  /** How many times one search may restart a stuck worker before giving up. */
  maxRestarts?: number;
}

/** A search's depth when the caller gives neither depth nor time. */
export const DEFAULT_DEPTH = 16;
export const MAX_MULTI_PV = 5;

interface Job {
  fen: string;
  turn: 'w' | 'b';
  multiPv: number;
  options: AnalyseOptions;
  resolve: (result: AnalysisResult) => void;
  reject: (error: Error) => void;
  /** Its `go` was sent to the current worker. */
  sent: boolean;
  restarts: number;
  depth: number;
  lines: Map<number, AnalysisLine>;
  cleanup: () => void;
}

export class StockfishEngine implements DeviceEngine {
  readonly #createWorker: () => EngineWorker;
  readonly #initTimeoutMs: number;
  readonly #silenceTimeoutMs: number;
  readonly #stopTimeoutMs: number;
  readonly #maxRestarts: number;

  #worker: EngineWorker | undefined;
  #ready: Promise<void> | undefined;
  /** Where the worker's lines go: the start-up steps, then the search. */
  #onLine: (line: string) => void = () => {};
  /** Set while starting: rejects the start-up with this reason (through `#endWorker`). */
  #failStart: ((reason: string) => void) | undefined;
  #queue: Job[] = [];
  #current: Job | undefined;
  /** A stopped search's `bestmove` hasn't arrived yet: nothing new is sent until it does. */
  #draining = false;
  #disposed = false;
  #timer: ReturnType<typeof setTimeout> | undefined;
  /** The MultiPV the worker was last set to. */
  #multiPv = 1;

  constructor(options: StockfishEngineOptions) {
    this.#createWorker = options.createWorker;
    this.#initTimeoutMs = options.initTimeoutMs ?? 10_000;
    this.#silenceTimeoutMs = options.silenceTimeoutMs ?? 15_000;
    this.#stopTimeoutMs = options.stopTimeoutMs ?? 3_000;
    this.#maxRestarts = options.maxRestarts ?? 1;
  }

  init(): Promise<void> {
    if (this.#disposed) return Promise.reject(closed());
    this.#ready ??= this.#start().catch((error: unknown) => {
      this.#ready = undefined; // a later call may try again
      throw error;
    });
    return this.#ready;
  }

  analyse(fen: string, options: AnalyseOptions = {}): Promise<AnalysisResult> {
    if (this.#disposed) return Promise.reject(closed());
    let checked: string;
    try {
      checked = checkFen(fen);
    } catch (error) {
      return Promise.reject(error as Error);
    }
    const { signal } = options;
    if (signal?.aborted) return Promise.reject(new SearchCancelledError());

    return new Promise<AnalysisResult>((resolve, reject) => {
      const job: Job = {
        fen: checked,
        turn: sideToMove(checked),
        multiPv: Math.min(Math.max(Math.trunc(options.multiPv ?? 1), 1), MAX_MULTI_PV),
        options,
        resolve,
        reject,
        sent: false,
        restarts: 0,
        depth: 0,
        lines: new Map(),
        cleanup: () => {},
      };
      if (signal) {
        const onAbort = () => this.#cancel(job);
        signal.addEventListener('abort', onAbort, { once: true });
        job.cleanup = () => signal.removeEventListener('abort', onAbort);
      }
      this.#queue.push(job);
      void this.#pump();
    });
  }

  stop(): void {
    for (const job of [...(this.#current ? [this.#current] : []), ...this.#queue]) {
      this.#cancel(job);
    }
  }

  dispose(): void {
    if (this.#disposed) return;
    this.stop();
    this.#disposed = true;
    this.#endWorker();
  }

  // ── Start-up ──────────────────────────────────────────────────────────────────────────────

  #start(): Promise<void> {
    return new Promise<void>((resolve, reject) => {
      let worker: EngineWorker;
      try {
        worker = this.#createWorker();
      } catch (error) {
        reject(new EngineUnavailableError(`The engine couldn't be loaded: ${describe(error)}`));
        return;
      }
      this.#worker = worker;
      this.#multiPv = 1;
      this.#failStart = (reason) => reject(new EngineUnavailableError(reason));

      let step: 'uciok' | 'readyok' = 'uciok';
      this.#onLine = (line) => {
        if (step === 'uciok' && line === 'uciok') {
          step = 'readyok';
          worker.postMessage('isready');
        } else if (step === 'readyok' && line === 'readyok') {
          this.#failStart = undefined;
          this.#clearTimer();
          this.#onLine = (searchLine) => this.#onSearchLine(searchLine);
          resolve();
        }
      };
      worker.onmessage = (event) => {
        if (this.#worker !== worker || typeof event.data !== 'string') return;
        for (const line of event.data.split('\n')) {
          const trimmed = line.trim();
          if (trimmed) this.#onLine(trimmed);
        }
      };
      worker.onerror = () => {
        if (this.#worker === worker) this.#onWorkerError();
      };

      this.#setTimer(this.#initTimeoutMs, () =>
        this.#endWorker('The engine took too long to start'),
      );
      worker.postMessage('uci');
    });
  }

  // ── Searches ──────────────────────────────────────────────────────────────────────────────

  async #pump(): Promise<void> {
    if (this.#current || this.#draining || this.#disposed) return;
    const job = this.#queue.shift();
    if (!job) return;
    this.#current = job;

    try {
      await this.init();
    } catch (error) {
      // It won't start: every waiting search fails the same way (they'd only wait as long again).
      for (const waiting of [job, ...this.#queue.splice(0)]) {
        if (waiting === job && this.#current !== job) continue; // cancelled meanwhile
        waiting.cleanup();
        waiting.reject(error as Error);
      }
      if (this.#current === job) this.#current = undefined;
      return;
    }
    if (this.#current !== job || this.#disposed) return; // cancelled while starting
    this.#send(job);
  }

  #send(job: Job): void {
    const worker = this.#worker;
    if (!worker) return;
    if (job.multiPv !== this.#multiPv) {
      worker.postMessage(`setoption name MultiPV value ${job.multiPv}`);
      this.#multiPv = job.multiPv;
    }
    worker.postMessage(`position fen ${job.fen}`);
    const { depth, movetimeMs } = job.options;
    const go = ['go'];
    if (depth !== undefined) go.push('depth', String(Math.max(1, Math.trunc(depth))));
    if (movetimeMs !== undefined) go.push('movetime', String(Math.max(1, Math.trunc(movetimeMs))));
    if (go.length === 1) go.push('depth', String(DEFAULT_DEPTH));
    worker.postMessage(go.join(' '));
    job.sent = true;
    this.#watch(job);
  }

  #onSearchLine(line: string): void {
    if (this.#draining) {
      if (parseBestMove(line) !== null) {
        this.#draining = false;
        this.#clearTimer();
        void this.#pump();
      }
      return;
    }
    const job = this.#current;
    if (!job?.sent) return;
    this.#watch(job);

    const bestMove = parseBestMove(line);
    if (bestMove !== null) {
      this.#clearTimer();
      this.#current = undefined;
      job.cleanup();
      job.resolve({ ...snapshot(job), bestMove });
      void this.#pump();
      return;
    }
    const info = parseInfoLine(line, job.turn);
    if (!info || info.multiPv > job.multiPv) return;
    job.lines.set(info.multiPv, info);
    job.depth = Math.max(job.depth, info.depth);
    job.options.onUpdate?.(snapshot(job));
  }

  #cancel(job: Job): void {
    job.cleanup();
    if (job === this.#current) {
      this.#current = undefined;
      if (job.sent && this.#worker) {
        this.#worker.postMessage('stop');
        this.#draining = true;
        this.#setTimer(this.#stopTimeoutMs, () => this.#restartWorker());
      }
    } else {
      const index = this.#queue.indexOf(job);
      if (index === -1) return; // already finished
      this.#queue.splice(index, 1);
    }
    job.reject(new SearchCancelledError());
    if (!this.#draining) void this.#pump();
  }

  // ── Watchdog ──────────────────────────────────────────────────────────────────────────────

  /** (Re)starts the silence timer for this search. */
  #watch(job: Job): void {
    const limit = this.#silenceTimeoutMs + (job.options.movetimeMs ?? 0);
    this.#setTimer(limit, () => this.#restartFor(job));
  }

  /** The search went silent: a new worker, and the search again (or give up). */
  #restartFor(job: Job): void {
    this.#endWorker();
    if (this.#current !== job) return;
    this.#current = undefined;
    job.restarts += 1;
    if (job.restarts > this.#maxRestarts) {
      job.cleanup();
      job.reject(new EngineUnavailableError('The engine stopped answering'));
    } else {
      job.sent = false;
      job.depth = 0;
      job.lines.clear();
      this.#queue.unshift(job);
    }
    void this.#pump();
  }

  /** A stopped search never said `bestmove`: start again with a new worker. */
  #restartWorker(): void {
    this.#endWorker();
    void this.#pump();
  }

  #onWorkerError(): void {
    if (this.#failStart) this.#endWorker('The engine failed to start');
    else if (this.#current?.sent) this.#restartFor(this.#current);
    else this.#restartWorker();
  }

  /** Ends the worker. One still starting fails with this reason. */
  #endWorker(reason = 'The engine was closed'): void {
    const failStart = this.#failStart;
    this.#failStart = undefined;
    this.#clearTimer();
    const worker = this.#worker;
    this.#worker = undefined;
    this.#ready = undefined;
    this.#draining = false;
    this.#onLine = () => {};
    if (worker) {
      worker.onmessage = null;
      worker.onerror = null;
      worker.terminate();
    }
    failStart?.(reason);
  }

  #setTimer(ms: number, onTimeout: () => void): void {
    this.#clearTimer();
    this.#timer = setTimeout(onTimeout, ms);
  }

  #clearTimer(): void {
    if (this.#timer !== undefined) clearTimeout(this.#timer);
    this.#timer = undefined;
  }
}

function snapshot(job: Job): AnalysisUpdate {
  return {
    fen: job.fen,
    depth: job.depth,
    lines: [...job.lines.values()].sort((a, b) => a.multiPv - b.multiPv),
  };
}

function closed(): EngineUnavailableError {
  return new EngineUnavailableError('The engine was closed');
}

function describe(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}
