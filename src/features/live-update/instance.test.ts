/** The app's single LiveUpdater (#77, #116): its settings and how its parts are wired. */
import { afterEach, describe, expect, it, vi } from 'vitest';

const LiveUpdater = vi.fn();
vi.mock('./liveUpdater.ts', () => ({ LiveUpdater }));
const fetchGitHubJson = vi.fn(async () => ({ tag_name: 'android-live' }));
vi.mock('../../shared/lib/appRelease.ts', () => ({ fetchGitHubJson }));
const getNativeLevel = vi.fn(async () => 1);
vi.mock('../../shared/native/appUpdater.ts', () => ({ getNativeLevel }));
const native = {
  applyBundleOnNextStart: vi.fn(async () => {}),
  downloadBundle: vi.fn(async () => ({ id: 'b', version: 'v' })),
  listBundles: vi.fn(async () => []),
};
vi.mock('../../shared/native/liveUpdater.ts', () => native);
const apkUpdater = { check: vi.fn(async () => {}) };
vi.mock('../app-update/instance.ts', () => ({ updater: apkUpdater }));

/** The options the module passed to `new LiveUpdater`, with these build settings. */
async function optionsWith(env: Record<string, string | undefined>) {
  vi.resetModules();
  LiveUpdater.mockClear();
  for (const [key, value] of Object.entries(env)) vi.stubEnv(key, value as string);
  await import('./instance.ts');
  return LiveUpdater.mock.calls[0]![0] as Record<string, unknown> & {
    storage: Pick<Storage, 'getItem' | 'setItem'>;
  };
}

afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
  localStorage.clear();
});

describe('live updater instance', () => {
  it('on only in builds made for live updates, with their build time', async () => {
    const on = await optionsWith({ NEXT_PUBLIC_LIVE_UPDATES: '1', NEXT_PUBLIC_BUILD_TIME: '1797' });
    expect(on).toMatchObject({ enabled: true, runningBuiltAt: 1797 });
    const off = await optionsWith({ NEXT_PUBLIC_LIVE_UPDATES: '', NEXT_PUBLIC_BUILD_TIME: 'x' });
    expect(off).toMatchObject({ enabled: false, runningBuiltAt: undefined });
    const zero = await optionsWith({ NEXT_PUBLIC_BUILD_TIME: '0' });
    expect(zero.runningBuiltAt).toBeUndefined();
  });

  it('wires the release, the native plugin and the APK updater', async () => {
    const options = await optionsWith({});
    await (options.fetchRelease as () => Promise<unknown>)();
    expect(fetchGitHubJson).toHaveBeenCalledWith(expect.stringContaining('android-live'));
    expect(options.nativeLevel).toBe(getNativeLevel);
    const release = { url: 'u', version: 'v', sessionKey: 'k', checksum: 'c' };
    await (options.download as (r: unknown) => Promise<unknown>)(release);
    expect(native.downloadBundle).toHaveBeenCalledWith(release);
    expect(options.downloaded).toBe(native.listBundles);
    expect(options.applyOnNextStart).toBe(native.applyBundleOnNextStart);
    (options.offerNativeUpdate as () => void)();
    expect(apkUpdater.check).toHaveBeenCalledWith({ force: true });
    expect((options.now as () => number)()).toBeCloseTo(Date.now(), -3);
  });

  it('storage works, and a disabled storage never throws', async () => {
    const { storage } = await optionsWith({});
    storage.setItem('k', 'v');
    expect(storage.getItem('k')).toBe('v');
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('denied');
    });
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('denied');
    });
    expect(storage.getItem('k')).toBeNull();
    expect(() => storage.setItem('k', 'v')).not.toThrow();
  });
});
