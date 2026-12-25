/**
 * The engine on the player's device (GitHub issue #129, part of #9): Stockfish compiled to
 * WebAssembly, run in a Web Worker, only for analysing finished games (#130). Games themselves,
 * and hints, stay on the server: the app never runs this engine during a game it is playing.
 *
 * Evaluations are always from **White's** side (positive = White is better), whoever is to move:
 * the engine itself answers from the side to move, and `uci.ts` turns that around for Black.
 */

/** One principal variation, as the engine last reported it. */
export interface AnalysisLine {
  /** 1 = the best line; 2, 3… with `multiPv` above 1. */
  multiPv: number;
  /** The depth (in plies) this line was found at. */
  depth: number;
  /** Centipawns from White's side; absent when the engine sees a forced mate. */
  evalCp?: number;
  /** Moves to mate from White's side: positive = White mates, negative = Black mates. */
  mate?: number;
  /** The line itself, in UCI notation ("e2e4", "e7e8q"). */
  pv: string[];
}

/** What a search knows so far: every line at its latest depth, best first. */
export interface AnalysisUpdate {
  fen: string;
  /** The deepest depth reported so far. */
  depth: number;
  lines: AnalysisLine[];
}

/** The finished search: its last update plus the engine's chosen move. */
export interface AnalysisResult extends AnalysisUpdate {
  /** UCI notation; absent in a finished position (mate or stalemate: "bestmove (none)"). */
  bestMove?: string;
}

export interface AnalyseOptions {
  /** Stop at this depth (plies). With `movetimeMs` too, whichever comes first. */
  depth?: number;
  /** Stop after this many milliseconds. */
  movetimeMs?: number;
  /** How many best lines to report (1–5). Default 1. */
  multiPv?: number;
  /** Called on every new line while the search runs: the stream of evaluations. */
  onUpdate?: (update: AnalysisUpdate) => void;
  /** Cancels this search (queued or running): it then rejects with `SearchCancelledError`. */
  signal?: AbortSignal;
}

/**
 * The engine as the app uses it. One search runs at a time: further `analyse` calls wait in a
 * queue, in order. `StockfishEngine` is the real one; `FakeDeviceEngine` answers from a script in
 * tests, which never load WebAssembly.
 */
export interface DeviceEngine {
  /** Starts the engine (once; later calls return the same promise). Rejects with `EngineUnavailableError`. */
  init(): Promise<void>;
  /** Analyses one position (a FEN that chess.js accepts). */
  analyse(fen: string, options: AnalyseOptions): Promise<AnalysisResult>;
  /** Stops the running search and empties the queue: all of them reject with `SearchCancelledError`. */
  stop(): void;
  /** Stops everything and ends the worker. The engine can't be used afterwards. */
  dispose(): void;
}

/** The engine can't run here: no WebAssembly or workers, or it failed to start or kept hanging. */
export class EngineUnavailableError extends Error {
  override name = 'EngineUnavailableError';
}

/** The search was stopped (`stop()`, `dispose()` or its `signal`) before it finished. */
export class SearchCancelledError extends Error {
  override name = 'SearchCancelledError';
  constructor() {
    super('The analysis was stopped');
  }
}

/** Not a position chess.js accepts: never sent to the engine. */
export class InvalidFenError extends Error {
  override name = 'InvalidFenError';
}
