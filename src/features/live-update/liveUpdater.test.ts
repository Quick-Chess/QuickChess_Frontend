import { beforeEach, describe, expect, it, vi } from 'vitest';
import { LIVE_CHECK_EVERY_MS, LiveUpdater, type LiveUpdaterDeps } from './liveUpdater.ts';

const URL =
  'https://github.com/Quick-Chess/QuickChess_Frontend/releases/download/android-live/bundle.zip';
const RUNNING = 1_700_000_000;

function releaseJson(builtAt: number, minNativeLevel = 1, version = `${builtAt}-abc1234`) {
  const meta = {
    version,
    builtAt,
    minNativeLevel,
    checksum: 'c'.repeat(64),
    sessionKey: 'iv:key-1234567890',
  };
  return {
    body: `<!-- quickchess-live-update\n${JSON.stringify(meta)}\n-->`,
    assets: [{ name: 'bundle.zip', browser_download_url: URL }],
  };
}

function setup(overrides: Partial<LiveUpdaterDeps> = {}) {
  const store = new Map<string, string>();
  let now = 10 * LIVE_CHECK_EVERY_MS;
  const deps: LiveUpdaterDeps = {
    enabled: true,
    runningBuiltAt: RUNNING,
    fetchRelease: vi.fn(async () => releaseJson(RUNNING + 60)),
    nativeLevel: vi.fn(async () => 1),
    download: vi.fn(async () => ({ id: 'b1' })),
    downloaded: vi.fn(async () => []),
    applyOnNextStart: vi.fn(async () => {}),
    offerNativeUpdate: vi.fn(),
    storage: { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => void store.set(k, v) },
    now: () => now,
    ...overrides,
  };
  return {
    deps,
    store,
    updater: new LiveUpdater(deps),
    later: (ms: number) => {
      now += ms;
    },
  };
}

describe('LiveUpdater', () => {
  beforeEach(() => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
  });

  it('downloads a newer bundle and uses it from the next start', async () => {
    const { deps, updater } = setup();
    expect(await updater.check()).toBe('scheduled');
    expect(deps.download).toHaveBeenCalledWith(
      expect.objectContaining({ version: `${RUNNING + 60}-abc1234`, url: URL }),
    );
    expect(deps.applyOnNextStart).toHaveBeenCalledWith('b1');
  });

  it('does nothing in apps without live updates or without a build time', async () => {
    for (const overrides of [{ enabled: false }, { runningBuiltAt: undefined }]) {
      const { deps, updater } = setup(overrides);
      expect(await updater.check({ force: true })).toBe('off');
      expect(deps.fetchRelease).not.toHaveBeenCalled();
    }
  });

  it('checks at most once an hour unless forced', async () => {
    const { deps, updater, later } = setup({
      fetchRelease: vi.fn(async () => releaseJson(RUNNING)),
    });
    expect(await updater.check()).toBe('up-to-date');
    later(LIVE_CHECK_EVERY_MS - 1);
    expect(await updater.check()).toBe('not-due');
    expect(await updater.check({ force: true })).toBe('up-to-date');
    later(LIVE_CHECK_EVERY_MS);
    expect(await updater.check()).toBe('up-to-date');
    expect(deps.fetchRelease).toHaveBeenCalledTimes(3);
  });

  it('never goes back to older or the same code', async () => {
    for (const builtAt of [RUNNING, RUNNING - 1]) {
      const { deps, updater } = setup({ fetchRelease: vi.fn(async () => releaseJson(builtAt)) });
      expect(await updater.check()).toBe('up-to-date');
      expect(deps.download).not.toHaveBeenCalled();
    }
  });

  it('offers the APK update when this APK is too old for the bundle', async () => {
    const { deps, updater } = setup({
      fetchRelease: vi.fn(async () => releaseJson(RUNNING + 60, 2)),
      nativeLevel: vi.fn(async () => 1),
    });
    expect(await updater.check()).toBe('needs-native');
    expect(deps.offerNativeUpdate).toHaveBeenCalledOnce();
    expect(deps.download).not.toHaveBeenCalled();
  });

  it('treats apps from before live updates as level 0', async () => {
    const { deps, updater } = setup({ nativeLevel: vi.fn(async () => 0) });
    expect(await updater.check()).toBe('needs-native');
    expect(deps.download).not.toHaveBeenCalled();
  });

  it('never retries a bundle that was rolled back', async () => {
    const { deps, updater } = setup();
    updater.rolledBack(`${RUNNING + 60}-abc1234`);
    expect(await updater.check()).toBe('rolled-back-before');
    expect(deps.download).not.toHaveBeenCalled();
  });

  it('does not download the same bundle twice', async () => {
    const { deps, updater } = setup();
    expect(await updater.check()).toBe('scheduled');
    expect(await updater.check({ force: true })).toBe('scheduled');
    expect(deps.download).toHaveBeenCalledOnce();
  });

  it('reuses a bundle already on the phone', async () => {
    const { deps, updater } = setup({
      downloaded: vi.fn(async () => [{ id: 'old', version: `${RUNNING + 60}-abc1234` }]),
    });
    expect(await updater.check()).toBe('scheduled');
    expect(deps.download).not.toHaveBeenCalled();
    expect(deps.applyOnNextStart).toHaveBeenCalledWith('old');
  });

  it('fails quietly and tries again next time', async () => {
    const { deps, updater } = setup({
      download: vi
        .fn()
        .mockRejectedValueOnce(new Error('checksum'))
        .mockResolvedValue({ id: 'b2' }),
    });
    expect(await updater.check()).toBe('failed');
    expect(deps.applyOnNextStart).not.toHaveBeenCalled();
    expect(await updater.check({ force: true })).toBe('scheduled');
    expect(deps.applyOnNextStart).toHaveBeenCalledWith('b2');
  });

  it('ignores a release it cannot read', async () => {
    const { updater } = setup({ fetchRelease: vi.fn(async () => ({ message: 'Not Found' })) });
    expect(await updater.check()).toBe('none');
  });

  it('runs one check at a time', async () => {
    let release!: (value: unknown) => void;
    const { deps, updater } = setup({
      fetchRelease: vi.fn(() => new Promise((resolve) => (release = resolve))),
    });
    const first = updater.check();
    expect(await updater.check({ force: true })).toBe('not-due');
    release(releaseJson(RUNNING + 60));
    expect(await first).toBe('scheduled');
    expect(deps.fetchRelease).toHaveBeenCalledOnce();
  });
});
