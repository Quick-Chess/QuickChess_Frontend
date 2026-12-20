/** A test Updater with a fake phone and a fake GitHub (tests only). */
import { vi } from 'vitest';
import { DownloadError, type NativeUpdater } from '../../shared/native/appUpdater.ts';
import { Updater } from './updater.ts';

export const SHA = 'f012657c1eb34c2c9a467f10ac3a7965242ec9b4af9a1db17ccf555270e91308';

export function githubRelease(version: string) {
  return {
    name: `QuickChess for Android ${version}`,
    tag_name: `android-v${version}`,
    assets: [
      {
        name: 'quickchess.apk',
        browser_download_url: `https://github.com/Quick-Chess/QuickChess_Frontend/releases/download/android-v${version}/quickchess.apk`,
        digest: `sha256:${SHA}`,
      },
    ],
  };
}

export function makeUpdater({
  installed = '1.0.3',
  latest = '1.0.4' as string | Error,
  download = 'ok' as 'ok' | 'checksum' | 'space' | 'network',
  allowed = true,
  now = 1_800_000_000_000,
  checkedAt = undefined as number | undefined,
} = {}) {
  const store = new Map<string, string>();
  if (checkedAt !== undefined) store.set('quickchess.appUpdateCheckedAt', String(checkedAt));
  const phone = { allowed };
  const native = {
    canInstall: vi.fn(async () => phone.allowed),
    openInstallSettings: vi.fn(async () => {}),
    download: vi.fn(async (_options: unknown, onProgress: (percent: number) => void) => {
      onProgress(50);
      if (download !== 'ok') throw new DownloadError(download, download);
      return '/cache/updates/quickchess-1.0.4.apk';
    }),
    install: vi.fn(async () => {}),
  } satisfies NativeUpdater;
  const fetchJson = vi.fn(async () => {
    if (latest instanceof Error) throw latest;
    return githubRelease(latest);
  });
  const updater = new Updater({
    native,
    installedVersion: async () => installed,
    fetchJson,
    storage: {
      getItem: (key) => store.get(key) ?? null,
      setItem: (key, value) => store.set(key, value),
    },
    now: () => now,
  });
  return { updater, native, fetchJson, phone, store };
}
