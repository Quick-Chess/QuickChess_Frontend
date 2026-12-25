/**
 * The engine for an analysis screen (#129): loaded on mount, disposed on leaving, paused while
 * the page is hidden or the battery is low, and "unavailable" (logged once) when it can't run.
 */
import { act, render, renderHook, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { FakeDeviceEngine } from '../engine/FakeDeviceEngine.ts';
import { resetEngineReport } from '../engine/loadDeviceEngine.ts';
import { EngineUnavailableError } from '../engine/types.ts';
import { AnalysisUnavailable } from '../ui/AnalysisUnavailable.tsx';
import { useDeviceEngine, type UseDeviceEngineOptions } from './useDeviceEngine.ts';

const STRONG = { hardwareConcurrency: 8, deviceMemory: 8 };
const charged = async () => ({ charging: true, level: 1 });

function setVisibility(state: 'hidden' | 'visible') {
  Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => state });
  act(() => {
    document.dispatchEvent(new Event('visibilitychange'));
  });
}

function mount(engine: FakeDeviceEngine, options: UseDeviceEngineOptions = {}) {
  return renderHook(() =>
    useDeviceEngine({
      load: async () => {
        await engine.init();
        return engine;
      },
      device: STRONG,
      getBattery: charged,
      ...options,
    }),
  );
}

afterEach(() => {
  resetEngineReport();
  setVisibility('visible');
  vi.restoreAllMocks();
});

describe('useDeviceEngine', () => {
  it('loading, then ready with the budget for this device', async () => {
    const engine = new FakeDeviceEngine();
    const { result } = mount(engine);
    expect(result.current.status).toBe('loading');

    await waitFor(() => expect(result.current.status).toBe('ready'));

    expect(result.current).toMatchObject({
      engine,
      paused: null,
      budget: { weak: false, multiPv: 3 },
    });
  });

  it('a weak device gets the smaller budget', async () => {
    const { result } = mount(new FakeDeviceEngine(), { device: { hardwareConcurrency: 2 } });

    await waitFor(() => expect(result.current.status).toBe('ready'));

    expect(result.current).toMatchObject({ budget: { weak: true, multiPv: 1 } });
  });

  it('leaving the screen disposes the engine (searches are cancelled)', async () => {
    const engine = new FakeDeviceEngine({ hold: true });
    const { result, unmount } = mount(engine);
    await waitFor(() => expect(result.current.status).toBe('ready'));
    const search = engine.analyse('4k3/8/8/8/8/8/8/R3K3 b - - 0 1');

    unmount();

    expect(engine.disposed).toBe(true);
    await expect(search).rejects.toThrow('stopped');
  });

  it('left before the engine finished loading: disposed when it arrives', async () => {
    const engine = new FakeDeviceEngine();
    let arrive: () => void = () => {};
    const { unmount } = mount(engine, {
      load: () => new Promise((resolve) => (arrive = () => resolve(engine))),
    });

    unmount();
    arrive();

    await waitFor(() => expect(engine.disposed).toBe(true));
  });

  it('a hidden page stops the running search and pauses until visible again', async () => {
    const engine = new FakeDeviceEngine({ hold: true });
    const { result } = mount(engine);
    await waitFor(() => expect(result.current.status).toBe('ready'));
    const search = engine.analyse('4k3/8/8/8/8/8/8/R3K3 b - - 0 1');

    setVisibility('hidden');

    await expect(search).rejects.toThrow('stopped');
    expect(result.current).toMatchObject({ paused: 'hidden' });
    setVisibility('visible');
    await waitFor(() => expect(result.current).toMatchObject({ paused: null }));
  });

  it('a low battery that is not charging pauses it', async () => {
    const engine = new FakeDeviceEngine();
    const { result } = mount(engine, { getBattery: async () => ({ charging: false, level: 0.1 }) });

    await waitFor(() =>
      expect(result.current).toMatchObject({ status: 'ready', paused: 'battery' }),
    );
    expect(engine.stopCount).toBeGreaterThan(0);
  });

  it("can't run here: unavailable, logged once however many screens ask", async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const failing = new FakeDeviceEngine({ failInit: true });

    const first = mount(failing);
    const second = mount(failing);

    await waitFor(() => expect(first.result.current.status).toBe('unavailable'));
    await waitFor(() => expect(second.result.current.status).toBe('unavailable'));
    expect(warn).toHaveBeenCalledTimes(1);
    expect(warn.mock.calls[0][1]).toBeInstanceOf(EngineUnavailableError);
  });
});

describe('AnalysisUnavailable', () => {
  it('a calm note, announced politely', () => {
    render(<AnalysisUnavailable />);

    expect(screen.getByRole('status')).toHaveTextContent(
      "Analysis isn't available on this device.",
    );
  });
});
