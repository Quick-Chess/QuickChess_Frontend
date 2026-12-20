/** The app's one Updater (GitHub issue #76), with the real native plugin and network. */
import { getAppVersion } from '../../shared/native/app.ts';
import { nativeUpdater } from '../../shared/native/appUpdater.ts';
import { withTimeout } from '../../shared/lib/timeout.ts';
import { Updater } from './updater.ts';

/** localStorage, or a no-op where it is disabled. */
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
      // storage disabled: checks just aren't throttled across restarts
    }
  },
};

async function fetchJson(url: string): Promise<unknown> {
  const response = await withTimeout(
    fetch(url, { headers: { accept: 'application/vnd.github+json' } }),
    15_000,
    'The update check',
  );
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  return response.json();
}

export const updater = new Updater({
  native: nativeUpdater,
  installedVersion: getAppVersion,
  fetchJson,
  storage,
  now: () => Date.now(),
});
