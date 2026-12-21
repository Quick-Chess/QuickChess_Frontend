/**
 * The Capacitor adapters (#71) on the website and inside the app (#116). The plugins are faked at
 * their import; `native` switches between the two places the code runs.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

let native = false;
vi.mock('../lib/platform.ts', () => ({ isNativeApp: () => native }));

type Listener = (event: unknown) => void;
const listeners = new Map<string, Listener>();
const removed: string[] = [];
const App = {
  addListener: vi.fn(async (event: string, listener: Listener) => {
    listeners.set(event, listener);
    return { remove: vi.fn(async () => void removed.push(event)) };
  }),
  exitApp: vi.fn(async () => {}),
  getInfo: vi.fn(async () => ({ version: '1.4.2' })),
};
const SplashScreen = { hide: vi.fn(async () => {}) };
const Browser = { open: vi.fn(async () => {}) };
vi.mock('@capacitor/app', () => ({ App }));
vi.mock('@capacitor/splash-screen', () => ({ SplashScreen }));
vi.mock('@capacitor/browser', () => ({ Browser }));

const app = await import('./app.ts');

/** Lets the adapters' dynamic imports and listener registration finish. */
const settle = () => new Promise((resolve) => setTimeout(resolve, 0));

beforeEach(() => {
  native = false;
  listeners.clear();
  removed.length = 0;
});

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe('on the website', () => {
  it('back button, exit and splash screen do nothing', async () => {
    const unsubscribe = app.onBackButton(() => {});
    unsubscribe();
    await app.exitApp();
    await app.hideSplashScreen();
    await settle();
    expect(App.addListener).not.toHaveBeenCalled();
    expect(App.exitApp).not.toHaveBeenCalled();
    expect(SplashScreen.hide).not.toHaveBeenCalled();
  });

  it('has no app version', async () => {
    await expect(app.getAppVersion()).resolves.toBeUndefined();
  });

  it('follows the page visibility for "active"', () => {
    const changes: boolean[] = [];
    const unsubscribe = app.onAppActiveChange((active) => changes.push(active));
    const visibility = vi.spyOn(document, 'visibilityState', 'get');

    visibility.mockReturnValue('hidden');
    document.dispatchEvent(new Event('visibilitychange'));
    visibility.mockReturnValue('visible');
    document.dispatchEvent(new Event('visibilitychange'));
    unsubscribe();
    document.dispatchEvent(new Event('visibilitychange'));

    expect(changes).toEqual([false, true]);
  });

  it('opens outside links in a new tab without access to this page', async () => {
    const open = vi.spyOn(window, 'open').mockReturnValue(null);
    await app.openExternal('https://example.com/');
    expect(open).toHaveBeenCalledWith('https://example.com/', '_blank', 'noopener,noreferrer');
    expect(Browser.open).not.toHaveBeenCalled();
  });
});

describe('inside the app', () => {
  beforeEach(() => {
    native = true;
  });

  it('calls the handler on the back button until unsubscribed', async () => {
    const handler = vi.fn();
    const unsubscribe = app.onBackButton(handler);
    await settle();
    listeners.get('backButton')?.({ canGoBack: true });
    expect(handler).toHaveBeenCalledWith({ canGoBack: true });

    unsubscribe();
    await settle();
    expect(removed).toEqual(['backButton']);
  });

  it('unsubscribing before the plugin loaded still removes the listener once it is added', async () => {
    const unsubscribe = app.onBackButton(() => {});
    unsubscribe(); // before the dynamic import finished
    await settle();
    await settle();
    expect(removed).toEqual(['backButton']);
  });

  it('reports the app going to the background and back', async () => {
    const changes: boolean[] = [];
    const unsubscribe = app.onAppActiveChange((active) => changes.push(active));
    await settle();
    listeners.get('appStateChange')?.({ isActive: false });
    listeners.get('appStateChange')?.({ isActive: true });
    expect(changes).toEqual([false, true]);

    unsubscribe();
    await settle();
    expect(removed).toEqual(['appStateChange']);
  });

  it('active-change: unsubscribing early removes the listener when it arrives', async () => {
    app.onAppActiveChange(() => {})();
    await settle();
    await settle();
    expect(removed).toEqual(['appStateChange']);
  });

  it('exits the app and hides the splash screen with a short fade', async () => {
    await app.exitApp();
    await app.hideSplashScreen();
    expect(App.exitApp).toHaveBeenCalledOnce();
    expect(SplashScreen.hide).toHaveBeenCalledWith({ fadeOutDuration: 200 });
  });

  it('reads the app version', async () => {
    await expect(app.getAppVersion()).resolves.toBe('1.4.2');
  });

  it('a failing version lookup gives no version instead of an error', async () => {
    App.getInfo.mockRejectedValueOnce(new Error('plugin missing'));
    await expect(app.getAppVersion()).resolves.toBeUndefined();
  });

  it('a version lookup that hangs gives up after 3 s (never holds up the app)', async () => {
    vi.useFakeTimers();
    App.getInfo.mockReturnValueOnce(new Promise(() => {}));
    const version = app.getAppVersion();
    await vi.advanceTimersByTimeAsync(3_000);
    await expect(version).resolves.toBeUndefined();
  });

  it('opens outside links in the in-app browser tab', async () => {
    const open = vi.spyOn(window, 'open');
    await app.openExternal('https://example.com/');
    expect(Browser.open).toHaveBeenCalledWith({ url: 'https://example.com/' });
    expect(open).not.toHaveBeenCalled();
  });
});
