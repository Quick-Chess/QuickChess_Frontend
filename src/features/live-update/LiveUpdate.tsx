/**
 * Live updates in the Android app (GitHub issue #77). Renders nothing; nothing on the website.
 *
 * On start it first confirms that this web code runs (notifyAppReady: a new bundle that never
 * gets here is rolled back after 10 s), then looks for a newer bundle, and again whenever the app
 * comes back to the front.
 */
import { useEffect } from 'react';
import { isNativeApp } from '../../shared/lib/platform.ts';
import { onAppActiveChange } from '../../shared/native/index.ts';
import { notifyAppReady, onBundleRolledBack } from '../../shared/native/liveUpdater.ts';
import { liveUpdater as appLiveUpdater } from './instance.ts';
import type { LiveUpdater } from './liveUpdater.ts';

export function LiveUpdate({ liveUpdater = appLiveUpdater }: { liveUpdater?: LiveUpdater }) {
  useEffect(() => {
    if (!isNativeApp()) return;
    void notifyAppReady().catch(() => {});
    const stopRollback = onBundleRolledBack((version) => liveUpdater.rolledBack(version));
    void liveUpdater.check();
    const stopActive = onAppActiveChange((active) => {
      if (active) void liveUpdater.check();
    });
    return () => {
      stopRollback();
      stopActive();
    };
  }, [liveUpdater]);
  return null;
}
