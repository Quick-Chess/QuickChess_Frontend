/** Loading the engine (#129): what it needs, and logging "unavailable" once. */
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  canRunDeviceEngine,
  loadDeviceEngine,
  reportEngineUnavailable,
  resetEngineReport,
} from './loadDeviceEngine.ts';
import { EngineUnavailableError } from './types.ts';

afterEach(() => {
  resetEngineReport();
  vi.unstubAllGlobals();
});

describe('canRunDeviceEngine', () => {
  const scope = (extra: object) => ({ ...extra }) as unknown as typeof globalThis;
  const wasm = { instantiate: () => {} };

  it('needs both Web Workers and WebAssembly', () => {
    expect(canRunDeviceEngine(scope({ Worker: function Worker() {}, WebAssembly: wasm }))).toBe(
      true,
    );
    expect(canRunDeviceEngine(scope({ WebAssembly: wasm }))).toBe(false);
    expect(canRunDeviceEngine(scope({ Worker: function Worker() {} }))).toBe(false);
  });
});

describe('loadDeviceEngine', () => {
  it('without Web Workers (jsdom, very old browsers): unavailable, nothing loaded', async () => {
    vi.stubGlobal('Worker', undefined);

    await expect(loadDeviceEngine()).rejects.toThrow(EngineUnavailableError);
  });

  it('a worker that never answers: unavailable after the start-up limit, and ended', async () => {
    // Imported once beforehand, so the dynamic import inside resolves at once under fake timers.
    await import('./StockfishEngine.ts');
    vi.useFakeTimers();
    const terminate = vi.fn();
    vi.stubGlobal(
      'Worker',
      vi.fn(function FakeWorker(this: Record<string, unknown>, url: string) {
        this.url = url;
        this.postMessage = () => {};
        this.terminate = terminate;
      }),
    );

    const loading = expect(loadDeviceEngine()).rejects.toThrow('The engine took too long to start');
    await vi.waitFor(() => expect(Worker).toHaveBeenCalled());
    await vi.advanceTimersByTimeAsync(10_000);

    await loading;
    expect(Worker).toHaveBeenCalledWith('/engine/19.0.2/stockfish-19-lite-single.js');
    expect(terminate).toHaveBeenCalled();
    vi.useRealTimers();
  });
});

describe('reportEngineUnavailable', () => {
  it('logs once per page load', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});

    reportEngineUnavailable(new Error('one'));
    reportEngineUnavailable(new Error('two'));

    expect(warn).toHaveBeenCalledTimes(1);
    warn.mockRestore();
  });
});
