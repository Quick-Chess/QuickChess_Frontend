/** The native in-app update plugin's adapter (#75, #116). */
import { beforeEach, describe, expect, it, vi } from 'vitest';

const handle = { remove: vi.fn(async () => {}) };
let progressListener: ((progress: { percent: number }) => void) | undefined;
const plugin = {
  nativeLevel: vi.fn(async () => ({ level: 2 })),
  canInstall: vi.fn(async () => ({ allowed: true })),
  openInstallSettings: vi.fn(async () => {}),
  download: vi.fn(async () => ({ path: '/cache/quickchess.apk' })),
  install: vi.fn(async () => {}),
  addListener: vi.fn(async (_event: string, listener: (p: { percent: number }) => void) => {
    progressListener = listener;
    return handle;
  }),
};
const registerPlugin = vi.fn(() => plugin);
vi.mock('@capacitor/core', () => ({ registerPlugin }));

const { DownloadError, getNativeLevel, nativeUpdater } = await import('./appUpdater.ts');

const OPTIONS = { url: 'https://example.com/q.apk', version: '1.0.9', sha256: 'abc' };

beforeEach(() => {
  progressListener = undefined;
  handle.remove.mockClear();
});

describe('native level', () => {
  it('reads the native level from the plugin (registered once)', async () => {
    await expect(getNativeLevel()).resolves.toBe(2);
    await getNativeLevel();
    expect(registerPlugin).toHaveBeenCalledTimes(1);
    expect(registerPlugin).toHaveBeenCalledWith('AppUpdater');
  });

  it('an older app without the method, or a strange answer, counts as level 0', async () => {
    plugin.nativeLevel.mockRejectedValueOnce(new Error('not implemented'));
    await expect(getNativeLevel()).resolves.toBe(0);
    plugin.nativeLevel.mockResolvedValueOnce({ level: 1.5 });
    await expect(getNativeLevel()).resolves.toBe(0);
  });
});

describe('nativeUpdater', () => {
  it('asks whether installing is allowed and opens the setting', async () => {
    await expect(nativeUpdater.canInstall()).resolves.toBe(true);
    plugin.canInstall.mockResolvedValueOnce({ allowed: false });
    await expect(nativeUpdater.canInstall()).resolves.toBe(false);
    await nativeUpdater.openInstallSettings();
    expect(plugin.openInstallSettings).toHaveBeenCalledOnce();
  });

  it('downloads with progress, returns the file, and stops listening', async () => {
    const progress: number[] = [];
    plugin.download.mockImplementationOnce(async () => {
      progressListener?.({ percent: 40 });
      progressListener?.({ percent: 100 });
      return { path: '/cache/quickchess.apk' };
    });

    await expect(nativeUpdater.download(OPTIONS, (p) => progress.push(p))).resolves.toBe(
      '/cache/quickchess.apk',
    );
    expect(plugin.download).toHaveBeenLastCalledWith(OPTIONS);
    expect(progress).toEqual([40, 100]);
    expect(handle.remove).toHaveBeenCalledOnce();
  });

  it.each([
    [{ code: 'CHECKSUM', message: 'bad hash' }, 'checksum', 'bad hash'],
    [{ code: 'NO_SPACE', message: 'disk full' }, 'space', 'disk full'],
    [{ code: 'TIMEOUT', message: 'slow' }, 'network', 'slow'],
    [null, 'network', 'Download failed'],
  ])(
    'a failed download (%o) → DownloadError %s, listener removed',
    async (error, reason, message) => {
      plugin.download.mockRejectedValueOnce(error);
      const failure = nativeUpdater.download(OPTIONS, () => {});
      await expect(failure).rejects.toBeInstanceOf(DownloadError);
      await expect(failure).rejects.toMatchObject({ reason, message, name: 'DownloadError' });
      expect(handle.remove).toHaveBeenCalledOnce();
    },
  );

  it('installs the downloaded file', async () => {
    await nativeUpdater.install('/cache/quickchess.apk');
    expect(plugin.install).toHaveBeenCalledWith({ path: '/cache/quickchess.apk' });
  });
});
