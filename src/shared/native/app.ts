/**
 * The Capacitor adapters (GitHub issue #71): the only module besides `shared/lib/platform.ts`
 * that talks to Capacitor plugins. Every function does nothing on the website, and the plugin
 * code is downloaded only inside the app (dynamic imports).
 */
import { isNativeApp } from '../lib/platform.ts';
import { withTimeout } from '../lib/timeout.ts';

type Unsubscribe = () => void;

/** Calls `handler` on the hardware back button / back gesture. Android app only. */
export function onBackButton(handler: (event: { canGoBack: boolean }) => void): Unsubscribe {
  if (!isNativeApp()) return () => {};
  let removed = false;
  let remove: (() => Promise<void>) | undefined;
  void import('@capacitor/app').then(async ({ App }) => {
    const handle = await App.addListener('backButton', handler);
    if (removed) void handle.remove();
    else remove = () => handle.remove();
  });
  return () => {
    removed = true;
    void remove?.();
  };
}

/** Closes the app (Android: back to the home screen; the process may stay cached). */
export async function exitApp(): Promise<void> {
  if (!isNativeApp()) return;
  const { App } = await import('@capacitor/app');
  await App.exitApp();
}

/**
 * Calls `listener(true)` when the app comes to the front and `listener(false)` when it goes to
 * the background (switching apps, locking the phone). In the app this is Capacitor's
 * `appStateChange`; on the website, the page's visibility. Used by the away rules (#74).
 */
export function onAppActiveChange(listener: (active: boolean) => void): Unsubscribe {
  if (!isNativeApp()) {
    const onVisibility = () => listener(document.visibilityState === 'visible');
    document.addEventListener('visibilitychange', onVisibility);
    return () => document.removeEventListener('visibilitychange', onVisibility);
  }
  let removed = false;
  let remove: (() => Promise<void>) | undefined;
  void import('@capacitor/app').then(async ({ App }) => {
    const handle = await App.addListener('appStateChange', ({ isActive }) => listener(isActive));
    if (removed) void handle.remove();
    else remove = () => handle.remove();
  });
  return () => {
    removed = true;
    void remove?.();
  };
}

/**
 * The native app's version name (e.g. "1.4.2", debug builds "1.4.2-debug"); undefined on the
 * website. Sent to the backend as the client version (backend #99, #100).
 */
export async function getAppVersion(): Promise<string | undefined> {
  if (!isNativeApp()) return undefined;
  const { App } = await import('@capacitor/app');
  // A version is a nicety (the client header): never let it hold up the app (#93).
  return withTimeout(App.getInfo(), 3_000, 'App.getInfo').then(
    (info) => info.version,
    () => undefined,
  );
}

/** Hides the launch screen (shown until the first screen is ready, see capacitor.config.ts). */
export async function hideSplashScreen(): Promise<void> {
  if (!isNativeApp()) return;
  const { SplashScreen } = await import('@capacitor/splash-screen');
  await SplashScreen.hide({ fadeOutDuration: 200 });
}

/** Opens an address outside the app in the phone's browser (a Custom Tab). */
export async function openExternal(url: string): Promise<void> {
  if (!isNativeApp()) {
    window.open(url, '_blank', 'noopener,noreferrer');
    return;
  }
  const { Browser } = await import('@capacitor/browser');
  await Browser.open({ url });
}
