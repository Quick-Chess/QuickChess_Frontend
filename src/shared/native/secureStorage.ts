/**
 * The refresh token's home in the Android app (GitHub issue #72): encrypted with a key held by
 * the Android Keystore (capacitor-secure-storage-plugin), so other apps, backups and a copied
 * data folder can't read it. Never localStorage.
 *
 * Only used inside the app (shared/api/instance.ts); the plugin is downloaded only there.
 *
 * Never return the plugin object from an async function (or `await` it): a Capacitor plugin
 * answers every property as a native method, `then` included, so the promise machinery calls a
 * native "then" that never answers and the app waits forever (#93). `withPlugin` calls the
 * method straight after the import and returns only the method's own promise, with a time limit.
 */
import type { SecureStoragePluginPlugin } from 'capacitor-secure-storage-plugin';
import type { TokenStorage } from '../api/tokenAuth.ts';
import { withTimeout } from '../lib/timeout.ts';

const KEY = 'qc.refreshToken';

/** Long enough for the Keystore on a slow phone; short enough that a stuck call isn't noticed. */
export const STORAGE_TIMEOUT_MS = 5_000;

async function withPlugin<T>(
  action: (plugin: SecureStoragePluginPlugin) => Promise<T>,
): Promise<T> {
  const module = await import('capacitor-secure-storage-plugin');
  return withTimeout(action(module.SecureStoragePlugin), STORAGE_TIMEOUT_MS, 'Secure storage');
}

export const secureTokenStorage: TokenStorage = {
  async load() {
    try {
      const { value } = await withPlugin((plugin) => plugin.get({ key: KEY }));
      return value || undefined;
    } catch {
      return undefined; // `get` rejects when there is no such key: no saved login
    }
  },
  async save(refreshToken) {
    await withPlugin((plugin) => plugin.set({ key: KEY, value: refreshToken }));
  },
  async clear() {
    await withPlugin((plugin) => plugin.remove({ key: KEY })).catch(() => undefined);
  },
};
