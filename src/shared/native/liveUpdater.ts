/**
 * Live updates of the app's web code (@capgo/capacitor-updater, GitHub issue #77). Inside the
 * Android app only; every function does nothing on the website.
 *
 * The plugin object is never returned from or awaited in async code (#93): each function imports
 * the module and calls the method at once.
 */
import { isNativeApp } from '../lib/platform.ts';

export interface DownloadedBundle {
  id: string;
  version: string;
}

/** Confirms that this web code started fine; without it a new bundle is rolled back after 10 s. */
export async function notifyAppReady(): Promise<void> {
  if (!isNativeApp()) return;
  const { CapacitorUpdater } = await import('@capgo/capacitor-updater');
  await CapacitorUpdater.notifyAppReady();
}

/** Downloads a signed bundle; the plugin checks its signature and checksum before keeping it. */
export async function downloadBundle(options: {
  url: string;
  version: string;
  sessionKey: string;
  checksum: string;
}): Promise<DownloadedBundle> {
  const { CapacitorUpdater } = await import('@capgo/capacitor-updater');
  const bundle = await CapacitorUpdater.download(options);
  return { id: bundle.id, version: bundle.version };
}

/**
 * Uses the bundle from the next start of the app (after it was closed), never while it runs:
 * no reload in the middle of a game, not even when switching apps.
 */
export async function applyBundleOnNextStart(id: string): Promise<void> {
  const { CapacitorUpdater } = await import('@capgo/capacitor-updater');
  await CapacitorUpdater.setMultiDelay({ delayConditions: [{ kind: 'kill' }] });
  await CapacitorUpdater.next({ id });
}

/** Bundles already downloaded on this phone. */
export async function listBundles(): Promise<DownloadedBundle[]> {
  const { CapacitorUpdater } = await import('@capgo/capacitor-updater');
  const { bundles } = await CapacitorUpdater.list();
  return bundles.map((bundle) => ({ id: bundle.id, version: bundle.version }));
}

/** Calls `listener` when a bundle failed and the app went back to the previous one. */
export function onBundleRolledBack(listener: (version: string) => void): () => void {
  if (!isNativeApp()) return () => {};
  let removed = false;
  let remove: (() => Promise<void>) | undefined;
  void import('@capgo/capacitor-updater').then(async ({ CapacitorUpdater }) => {
    const handle = await CapacitorUpdater.addListener('updaterEvent', (event) => {
      if (event.type === 'updateFailed') listener(event.data.bundle.version);
    });
    if (removed) void handle.remove();
    else remove = () => handle.remove();
  });
  return () => {
    removed = true;
    void remove?.();
  };
}
