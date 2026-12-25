/**
 * Starting the engine on this device (GitHub issue #129), only when an analysis screen asks for
 * it: `StockfishEngine` comes in through a dynamic import (its own chunk, not the main bundle) and
 * the engine files (`public/engine/…`, about 1.9 MB) are fetched only when the worker starts.
 */
import { ENGINE_SCRIPT } from './engineFiles.ts';
import { EngineUnavailableError, type DeviceEngine } from './types.ts';

/** Workers and WebAssembly: what the engine needs. */
export function canRunDeviceEngine(scope: typeof globalThis = globalThis): boolean {
  return (
    typeof scope.Worker === 'function' &&
    typeof scope.WebAssembly === 'object' &&
    typeof scope.WebAssembly?.instantiate === 'function'
  );
}

/** Creates and starts the engine; rejects with `EngineUnavailableError` if it can't run here. */
export async function loadDeviceEngine(): Promise<DeviceEngine> {
  if (!canRunDeviceEngine()) {
    throw new EngineUnavailableError('This browser has no WebAssembly or Web Workers');
  }
  const { StockfishEngine } = await import('./StockfishEngine.ts');
  const engine = new StockfishEngine({ createWorker: () => new Worker(ENGINE_SCRIPT) });
  try {
    await engine.init();
  } catch (error) {
    engine.dispose();
    throw error;
  }
  return engine;
}

let reported = false;

/** Logs why the engine is unavailable, once per page load (it would repeat on every screen). */
export function reportEngineUnavailable(error: unknown): void {
  if (reported) return;
  reported = true;
  console.warn('[analysis] The engine is not available on this device:', error);
}

/** Tests only. */
export function resetEngineReport(): void {
  reported = false;
}
