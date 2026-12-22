/**
 * Clean-up after the Android app moved to cookies (GitHub issue #136). Versions before it kept a
 * refresh token in secure storage (capacitor-secure-storage-plugin, Android Keystore; #72). It
 * is never used again, so it is deleted once at start: no credential stays on the phone. Remove
 * this file and the plugin once no app from before #136 can be installed (frontend #137 raised
 * MIN_ANDROID_VERSION), together with the backend's token login (backend #131).
 *
 * Only used inside the app (shared/api/instance.ts); the plugin is downloaded only there.
 *
 * Never return the plugin object from an async function (or `await` it): a Capacitor plugin
 * answers every property as a native method, `then` included, so the promise machinery calls a
 * native "then" that never answers and the app waits forever (#93). The method is called straight
 * after the import, and only its own promise is awaited, with a time limit.
 */
import { withTimeout } from '../lib/timeout.ts';

const KEY = 'qc.refreshToken';

/** Long enough for the Keystore on a slow phone; short enough that a stuck call isn't noticed. */
export const STORAGE_TIMEOUT_MS = 5_000;

/** Delete the old refresh token, if any. Never throws: there is usually none. */
export async function forgetOldRefreshToken(): Promise<void> {
  try {
    const { SecureStoragePlugin } = await import('capacitor-secure-storage-plugin');
    await withTimeout(
      SecureStoragePlugin.remove({ key: KEY }),
      STORAGE_TIMEOUT_MS,
      'Secure storage',
    );
  } catch {
    // `remove` rejects when there is no such key
  }
}
