/** The live-update plugin's adapter (#77, #116): Capgo's CapacitorUpdater behind small calls. */
import { beforeEach, describe, expect, it, vi } from 'vitest';

let native = true;
vi.mock('../lib/platform.ts', () => ({ isNativeApp: () => native }));

let updaterListener: ((event: unknown) => void) | undefined;
const remove = vi.fn(async () => {});
const CapacitorUpdater = {
  notifyAppReady: vi.fn(async () => {}),
  download: vi.fn(async () => ({ id: 'b1', version: '1797.0.0', status: 'pending' })),
  setMultiDelay: vi.fn(async () => {}),
  next: vi.fn(async () => {}),
  list: vi.fn(async () => ({
    bundles: [
      { id: 'b1', version: '1797.0.0', status: 'success' },
      { id: 'b2', version: '1798.0.0', status: 'pending' },
    ],
  })),
  addListener: vi.fn(async (_event: string, listener: (event: unknown) => void) => {
    updaterListener = listener;
    return { remove };
  }),
};
vi.mock('@capgo/capacitor-updater', () => ({ CapacitorUpdater }));

const live = await import('./liveUpdater.ts');
const settle = () => new Promise((resolve) => setTimeout(resolve, 0));

beforeEach(() => {
  native = true;
  updaterListener = undefined;
  remove.mockClear();
  CapacitorUpdater.notifyAppReady.mockClear();
});

describe('live updates', () => {
  it('tells the plugin the app started fine (in the app only)', async () => {
    await live.notifyAppReady();
    expect(CapacitorUpdater.notifyAppReady).toHaveBeenCalledOnce();
    native = false;
    await live.notifyAppReady();
    expect(CapacitorUpdater.notifyAppReady).toHaveBeenCalledOnce();
  });

  it('downloads a bundle and returns only its id and version', async () => {
    const options = { url: 'https://x/b.zip', version: '1797.0.0', sessionKey: 'k', checksum: 'c' };
    await expect(live.downloadBundle(options)).resolves.toEqual({ id: 'b1', version: '1797.0.0' });
    expect(CapacitorUpdater.download).toHaveBeenCalledWith(options);
  });

  it('applies a bundle at the next full restart, never in the middle of a game', async () => {
    await live.applyBundleOnNextStart('b2');
    expect(CapacitorUpdater.setMultiDelay).toHaveBeenCalledWith({
      delayConditions: [{ kind: 'kill' }],
    });
    expect(CapacitorUpdater.next).toHaveBeenCalledWith({ id: 'b2' });
    expect(CapacitorUpdater.setMultiDelay.mock.invocationCallOrder[0]).toBeLessThan(
      CapacitorUpdater.next.mock.invocationCallOrder[0]!,
    );
  });

  it('lists the downloaded bundles', async () => {
    await expect(live.listBundles()).resolves.toEqual([
      { id: 'b1', version: '1797.0.0' },
      { id: 'b2', version: '1798.0.0' },
    ]);
  });

  it('reports a bundle that failed and was rolled back; other events are ignored', async () => {
    const rolledBack = vi.fn();
    const unsubscribe = live.onBundleRolledBack(rolledBack);
    await settle();
    updaterListener?.({ type: 'updateFailed', data: { bundle: { version: '1798.0.0' } } });
    updaterListener?.({ type: 'downloadComplete', data: { bundle: { version: '1799.0.0' } } });
    expect(rolledBack).toHaveBeenCalledExactlyOnceWith('1798.0.0');

    unsubscribe();
    await settle();
    expect(remove).toHaveBeenCalledOnce();
  });

  it('unsubscribing before the plugin loaded removes the listener when it arrives', async () => {
    live.onBundleRolledBack(() => {})();
    await settle();
    await settle();
    expect(remove).toHaveBeenCalledOnce();
  });

  it('on the website nothing is listened to', async () => {
    native = false;
    CapacitorUpdater.addListener.mockClear();
    live.onBundleRolledBack(() => {})();
    await settle();
    expect(CapacitorUpdater.addListener).not.toHaveBeenCalled();
  });
});
