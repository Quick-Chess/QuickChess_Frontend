/**
 * The app's one ApiClient, pointed at the backend from the build settings (urls.ts).
 * (Not named apiClient.ts: on Windows and macOS that is the same file as ApiClient.ts.)
 */
import { isNativeApp, isStandalonePwa } from '../lib/platform.ts';
import { reportUpgradeRequired } from '../lib/upgradeRequired.ts';
import { getAppVersion } from '../native/app.ts';
import { secureTokenStorage } from '../native/secureStorage.ts';
import { ApiClient } from './ApiClient.ts';
import { TokenAuth } from './tokenAuth.ts';
import { apiUrl } from './urls.ts';

/**
 * Website: cookies. Android app: tokens (GitHub issue #72), decided once here; nothing else in
 * the app knows which.
 */
export const apiClient = new ApiClient({
  url: apiUrl,
  onUpgradeRequired: reportUpgradeRequired,
  // The Home Screen app (#68) says so, for the Insights numbers (backend #106).
  extraHeaders: (): Record<string, string> =>
    isStandalonePwa() ? { 'x-quickchess-surface': 'home-screen' } : {},
  ...(isNativeApp() && {
    tokenAuth: new TokenAuth({
      storage: secureTokenStorage,
      client: async () => `android/${(await getAppVersion()) ?? '0.0.0'}`,
    }),
  }),
});
