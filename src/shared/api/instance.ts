/**
 * The app's one ApiClient, pointed at the backend from the build settings (urls.ts).
 * (Not named apiClient.ts: on Windows and macOS that is the same file as ApiClient.ts.)
 *
 * The website and the Android app use it the same way, with the API's cookies (GitHub issue
 * #136: the app's page runs on https://chess.quadtekk.in, the API's site).
 */
import { isNativeApp, isStandalonePwa } from '../lib/platform.ts';
import { reportUpgradeRequired } from '../lib/upgradeRequired.ts';
import { forgetOldRefreshToken } from '../native/secureStorage.ts';
import { ApiClient } from './ApiClient.ts';
import { apiUrl } from './urls.ts';

export const apiClient = new ApiClient({
  url: apiUrl,
  onUpgradeRequired: reportUpgradeRequired,
  // The Home Screen app (#68) says so, for the Insights numbers (backend #106).
  extraHeaders: (): Record<string, string> =>
    isStandalonePwa() ? { 'x-quickchess-surface': 'home-screen' } : {},
});

// Apps from before #136 kept a refresh token in secure storage; it is never used again.
if (isNativeApp()) void forgetOldRefreshToken();
