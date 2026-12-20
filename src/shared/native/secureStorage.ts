/**
 * The refresh token's home in the Android app (GitHub issue #72): encrypted with a key held by
 * the Android Keystore (capacitor-secure-storage-plugin), so other apps, backups and a copied
 * data folder can't read it. Never localStorage.
 *
 * Only used inside the app (shared/api/instance.ts); the plugin is downloaded only there.
 */
import type { TokenStorage } from '../api/tokenAuth.ts';

const KEY = 'qc.refreshToken';

async function plugin() {
  const { SecureStoragePlugin } = await import('capacitor-secure-storage-plugin');
  return SecureStoragePlugin;
}

export const secureTokenStorage: TokenStorage = {
  async load() {
    const storage = await plugin();
    // `get` rejects when the key doesn't exist: that means "no token".
    return storage.get({ key: KEY }).then(
      ({ value }) => value || undefined,
      () => undefined,
    );
  },
  async save(refreshToken) {
    await (await plugin()).set({ key: KEY, value: refreshToken });
  },
  async clear() {
    await (await plugin()).remove({ key: KEY }).catch(() => undefined);
  },
};
