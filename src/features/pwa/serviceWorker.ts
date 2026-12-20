/**
 * Registers the service worker (dist/sw.js, GitHub issue #68) and reports when a new build is
 * ready. Only on the website, built for production, on https (or localhost): the Android app
 * serves its own bundled copy, and `next dev` has no sw.js.
 *
 * A new build waits until `applyUpdate()`: the page reloads once the new worker takes over.
 */
import { isNativeApp } from '../../shared/lib/platform.ts';

/** How often an open page asks whether a new build was deployed. */
export const UPDATE_CHECK_MS = 30 * 60 * 1000;

let waiting: ServiceWorker | undefined;
const listeners = new Set<() => void>();

export function updateReady(): boolean {
  return waiting !== undefined;
}

export function onUpdateReady(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

function setWaiting(worker: ServiceWorker | null | undefined) {
  if (!worker || worker === waiting) return;
  waiting = worker;
  for (const listener of listeners) listener();
}

export function canUseServiceWorker(): boolean {
  if (typeof window === 'undefined' || !('serviceWorker' in navigator)) return false;
  if (isNativeApp() || process.env.NODE_ENV !== 'production') return false;
  const { protocol, hostname } = window.location;
  return protocol === 'https:' || hostname === 'localhost' || hostname === '127.0.0.1';
}

export async function registerServiceWorker(): Promise<void> {
  if (!canUseServiceWorker()) return;
  const registration = await navigator.serviceWorker.register('/sw.js');
  const hadController = () => navigator.serviceWorker.controller !== null;

  // Already downloaded on an earlier visit, waiting for a reload.
  if (registration.waiting && hadController()) setWaiting(registration.waiting);

  registration.addEventListener('updatefound', () => {
    const installing = registration.installing;
    installing?.addEventListener('statechange', () => {
      // The first install (no controller yet) isn't an update.
      if (installing.state === 'installed' && hadController()) setWaiting(installing);
    });
  });

  // Look for a new deploy now and then, and when the app comes back to the front.
  const check = () => void registration.update().catch(() => {});
  setInterval(check, UPDATE_CHECK_MS);
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') check();
  });
}

/** "Reload": let the waiting build take over, then reload the page once. */
export function applyUpdate(): void {
  if (!waiting) {
    window.location.reload();
    return;
  }
  let reloaded = false;
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (reloaded) return;
    reloaded = true;
    window.location.reload();
  });
  waiting.postMessage('SKIP_WAITING');
}

/** Tests only. */
export function resetServiceWorkerState(): void {
  waiting = undefined;
  listeners.clear();
}
