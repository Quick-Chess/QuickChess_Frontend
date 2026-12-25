/**
 * Analysing a whole game (GitHub issue #130): every position, one after another, on the device
 * engine (#129), with the results shown as they come.
 *
 * - Opens from the cache when this game was analysed before (the deep run first, then this
 *   device's budget): instant, and the engine isn't needed.
 * - Otherwise starts at once. Each finished position re-renders, which starts the next one
 *   (one effect run per position, so cancelling is just leaving the effect).
 * - **Stop** keeps what is done; **Continue** carries on from there. Leaving the screen, a hidden
 *   page or a low battery stops the running search too (useDeviceEngine); it resumes on its own
 *   when the page is back.
 * - **Re-analyse deeper:** everything again with `DEEP_BUDGET`, stored apart.
 * - Finished positions (mate, stalemate) are worked out without the engine.
 */
import { useEffect, useMemo, useState } from 'react';
import { positionsOf, type PlayedMove } from '../../../entities/game/index.ts';
import { ENGINE_VERSION } from '../engine/engineFiles.ts';
import { EngineUnavailableError, SearchCancelledError } from '../engine/types.ts';
import { finishedPositionEval, fromEngine, type PositionEval } from '../lib/evaluation.ts';
import { BOOK_LINES, BOOK_PLIES } from '../lib/review.ts';
import { useDeviceEngine, type PauseReason } from './useDeviceEngine.ts';
import { cacheKey } from './analysisCache.ts';
import { DEEP_BUDGET, gameBudgetFor, type GameBudget } from './gameBudget.ts';
import { getAnalysisServices } from './services.ts';

export type AnalysisStatus =
  /** Looking in the cache. */
  | 'opening'
  | 'running'
  /** Running, but waiting for a visible page or a charged battery. */
  | 'paused'
  /** Stopped by the player; Continue resumes. */
  | 'stopped'
  | 'done'
  /** The engine can't run here (and nothing was cached). */
  | 'unavailable';

export interface GameAnalysis {
  status: AnalysisStatus;
  positions: string[];
  /** One per position, undefined until analysed. */
  evals: (PositionEval | undefined)[];
  /** How many positions are analysed. */
  done: number;
  /** The position being analysed next (n = after move n). */
  analysing: number;
  budget: GameBudget;
  /** Why it's paused (with status 'paused'). */
  pauseReason: PauseReason | null;
  /** Opened from the device's cache. */
  fromCache: boolean;
  /** The engine is loaded (Re-analyse deeper and Continue need it). */
  engineReady: boolean;
  stop(): void;
  resume(): void;
  analyseDeeper(): void;
}

export function useGameAnalysis(game: {
  gameId: string;
  moves: PlayedMove[];
  finalFen: string;
}): GameAnalysis {
  // Read once per screen: the same engine and cache for its whole life.
  const [services] = useState(getAnalysisServices);
  const engineState = useDeviceEngine({
    load: services.loadEngine,
    device: services.device,
    getBattery: services.getBattery,
  });
  const positions = useMemo(
    () => positionsOf(game.moves, game.finalFen),
    [game.moves, game.finalFen],
  );

  const deviceBudget = engineState.status === 'ready' ? engineState.budget : undefined;
  const [budget, setBudget] = useState<GameBudget | null>(null);
  const [evals, setEvals] = useState<(PositionEval | undefined)[]>(() =>
    positions.map(() => undefined),
  );
  /** 'done': opened from the cache. A run that completes stays 'running' (status says done). */
  const [wanted, setWanted] = useState<'opening' | 'running' | 'stopped' | 'done'>('opening');
  const [fromCache, setFromCache] = useState(false);

  // 1. The cache: a deep run first, then the quick one for a normal or a weak device.
  useEffect(() => {
    let left = false;
    void (async () => {
      for (const candidate of [
        DEEP_BUDGET,
        gameBudgetFor({ weak: false }),
        gameBudgetFor({ weak: true }),
      ]) {
        const stored = await services.cache.get(cacheKey(game.gameId, ENGINE_VERSION, candidate));
        if (left) return;
        if (stored && stored.evals.length === positions.length) {
          setEvals(stored.evals);
          setBudget(candidate);
          setFromCache(true);
          setWanted('done');
          return;
        }
      }
      if (!left) setWanted('running');
    })();
    return () => {
      left = true;
    };
  }, [services.cache, game.gameId, positions.length]);

  // The budget for a fresh run is the device's, once the engine has said what it is.
  const activeBudget =
    budget ?? (deviceBudget ? gameBudgetFor(deviceBudget) : gameBudgetFor({ weak: false }));
  const engine = engineState.status === 'ready' ? engineState.engine : undefined;
  const paused = engineState.status === 'ready' && engineState.paused !== null;

  // Finished positions (mate, stalemate) need no engine: filled in at once.
  const finished = useMemo(() => positions.map(finishedPositionEval), [positions]);
  const known = useMemo(
    () => evals.map((evaluation, index) => evaluation ?? finished[index]),
    [evals, finished],
  );
  const next = known.findIndex((evaluation) => evaluation === undefined);
  const complete = wanted !== 'opening' && next === -1;

  // 2. One position per effect run.
  useEffect(() => {
    if (wanted !== 'running' || next === -1 || !engine || paused) return;
    const controller = new AbortController();
    engine
      .analyse(positions[next], {
        depth: activeBudget.depth,
        movetimeMs: activeBudget.movetimeMs,
        multiPv: next < BOOK_PLIES ? BOOK_LINES : 1,
        signal: controller.signal,
      })
      .then(
        (result) => setEvals((previous) => replaceAt(previous, next, fromEngine(result))),
        (error: unknown) => {
          if (error instanceof SearchCancelledError) return; // stopped, paused or left
          if (error instanceof EngineUnavailableError) setWanted('stopped');
        },
      );
    return () => controller.abort();
  }, [wanted, next, positions, engine, paused, activeBudget]);

  // 3. A run that finished here (not one opened from the cache): keep it on the device.
  useEffect(() => {
    if (wanted !== 'running' || !complete) return;
    void services.cache.set(cacheKey(game.gameId, ENGINE_VERSION, activeBudget), {
      evals: known as PositionEval[],
      savedAt: new Date().toISOString(),
    });
  }, [wanted, complete, known, activeBudget, services.cache, game.gameId]);

  const unavailable = engineState.status === 'unavailable';
  const status: AnalysisStatus =
    wanted === 'opening'
      ? 'opening'
      : complete
        ? 'done'
        : unavailable
          ? 'unavailable'
          : wanted === 'stopped'
            ? 'stopped'
            : paused
              ? 'paused'
              : 'running';

  return {
    status,
    positions,
    evals: known,
    done: known.filter(Boolean).length,
    analysing: next === -1 ? positions.length - 1 : next,
    budget: activeBudget,
    pauseReason: engineState.status === 'ready' ? engineState.paused : null,
    fromCache,
    engineReady: engine !== undefined,
    stop: () => {
      if (wanted === 'running' && !complete) setWanted('stopped');
    },
    resume: () => {
      if (wanted === 'stopped') setWanted('running');
    },
    analyseDeeper: () => {
      setBudget(DEEP_BUDGET);
      setFromCache(false);
      setEvals(positions.map(() => undefined));
      setWanted('running');
    },
  };
}

function replaceAt<T>(list: T[], index: number, value: T): T[] {
  const copy = list.slice();
  copy[index] = value;
  return copy;
}
