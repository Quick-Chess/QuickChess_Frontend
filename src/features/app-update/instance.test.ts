/** The app's single APK Updater (#75, #116): how its parts are wired, and its storage. */
import { afterEach, describe, expect, it, vi } from 'vitest';

const Updater = vi.fn();
vi.mock('./updater.ts', () => ({ Updater }));
const getAppVersion = vi.fn(async () => '1.0.9');
vi.mock('../../shared/native/app.ts', () => ({ getAppVersion }));
const nativeUpdater = { canInstall: vi.fn() };
vi.mock('../../shared/native/appUpdater.ts', () => ({ nativeUpdater }));
const fetchGitHubJson = vi.fn();
vi.mock('../../shared/lib/appRelease.ts', () => ({ fetchGitHubJson }));

await import('./instance.ts');
const options = Updater.mock.calls[0]![0] as {
  native: unknown;
  installedVersion: unknown;
  fetchJson: unknown;
  storage: Pick<Storage, 'getItem' | 'setItem'>;
  now: () => number;
};

afterEach(() => {
  vi.restoreAllMocks();
  localStorage.clear();
});

describe('app updater instance', () => {
  it('uses the native plugin, the installed version and GitHub releases', () => {
    expect(options.native).toBe(nativeUpdater);
    expect(options.installedVersion).toBe(getAppVersion);
    expect(options.fetchJson).toBe(fetchGitHubJson);
    expect(options.now()).toBeCloseTo(Date.now(), -3);
  });

  it('remembers in localStorage, and never throws when storage is disabled', () => {
    options.storage.setItem('k', 'v');
    expect(options.storage.getItem('k')).toBe('v');
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('denied');
    });
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('denied');
    });
    expect(options.storage.getItem('k')).toBeNull();
    expect(() => options.storage.setItem('k', 'v')).not.toThrow();
  });
});
