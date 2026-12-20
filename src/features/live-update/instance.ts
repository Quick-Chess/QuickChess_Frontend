/** The app's one LiveUpdater (GitHub issue #77), with the real plugin and network. */
import { fetchGitHubJson } from '../../shared/lib/appRelease.ts';
import { getNativeLevel } from '../../shared/native/appUpdater.ts';
import {
  applyBundleOnNextStart,
  downloadBundle,
  listBundles,
} from '../../shared/native/liveUpdater.ts';
import { updater as apkUpdater } from '../app-update/instance.ts';
import { LIVE_RELEASE_API } from './liveRelease.ts';
import { LiveUpdater } from './liveUpdater.ts';

const storage: Pick<Storage, 'getItem' | 'setItem'> = {
  getItem: (key) => {
    try {
      return localStorage.getItem(key);
    } catch {
      return null;
    }
  },
  setItem: (key, value) => {
    try {
      localStorage.setItem(key, value);
    } catch {
      // storage disabled
    }
  },
};

const builtAt = Number(process.env.NEXT_PUBLIC_BUILD_TIME);

export const liveUpdater = new LiveUpdater({
  enabled: process.env.NEXT_PUBLIC_LIVE_UPDATES === '1',
  runningBuiltAt: Number.isInteger(builtAt) && builtAt > 0 ? builtAt : undefined,
  fetchRelease: () => fetchGitHubJson(LIVE_RELEASE_API),
  nativeLevel: getNativeLevel,
  download: (release) => downloadBundle(release),
  downloaded: listBundles,
  applyOnNextStart: applyBundleOnNextStart,
  offerNativeUpdate: () => void apkUpdater.check({ force: true }),
  storage,
  now: () => Date.now(),
});
