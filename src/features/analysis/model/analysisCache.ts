/**
 * Finished analyses kept on the device (GitHub issue #130), so reopening a game's analysis is
 * instant. Keyed by game, engine version and budget: a new engine or a deeper run is stored
 * apart. In IndexedDB (a database of its own, `quickchess-analysis`); nothing is sent anywhere.
 *
 * Every failure (private browsing, storage full, no IndexedDB) just means "not cached": the
 * analysis then runs again.
 */
import type { PositionEval } from '../lib/evaluation.ts';
import type { GameBudget } from './gameBudget.ts';

export interface StoredAnalysis {
  evals: PositionEval[];
  /** ISO time. */
  savedAt: string;
}

export interface AnalysisCache {
  get(key: string): Promise<StoredAnalysis | undefined>;
  set(key: string, value: StoredAnalysis): Promise<void>;
}

export function cacheKey(gameId: string, engineVersion: string, budget: GameBudget): string {
  return `${gameId}|${engineVersion}|${budget.name}-d${budget.depth}-t${budget.movetimeMs}`;
}

/** For tests (and where IndexedDB is missing): kept only while the page is open. */
export function createMemoryCache(): AnalysisCache {
  const store = new Map<string, StoredAnalysis>();
  return {
    get: async (key) => store.get(key),
    set: async (key, value) => {
      store.set(key, value);
    },
  };
}

const DB_NAME = 'quickchess-analysis';
const STORE = 'analyses';

function openDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, 1);
    request.onupgradeneeded = () => request.result.createObjectStore(STORE);
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

function run<T>(mode: IDBTransactionMode, use: (store: IDBObjectStore) => IDBRequest<T>) {
  return openDatabase().then((db) =>
    new Promise<T>((resolve, reject) => {
      const request = use(db.transaction(STORE, mode).objectStore(STORE));
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    }).finally(() => db.close()),
  );
}

export function createIndexedDbCache(): AnalysisCache {
  if (typeof indexedDB === 'undefined') return createMemoryCache();
  return {
    get: (key) =>
      run<StoredAnalysis | undefined>('readonly', (store) => store.get(key)).catch(() => undefined),
    set: (key, value) =>
      run('readwrite', (store) => store.put(value, key)).then(
        () => undefined,
        () => undefined,
      ),
  };
}
