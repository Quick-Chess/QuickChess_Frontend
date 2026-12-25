/**
 * QuickChess service worker (GitHub issue #68): the Home Screen app opens instantly and works
 * offline as far as it can. Written to dist/sw.js after each build by
 * scripts/make-service-worker.mjs, which fills in BUILD, PRECACHE and ENGINE.
 *
 * Rules:
 * - Only GET requests to this site are handled. The API (its own address), the game WebSocket,
 *   GitHub and anything else go to the network untouched: never cached.
 * - Pages (navigations): the app is one page, so every address gets this build's cached
 *   index.html; without it, the network; without both, offline.html.
 * - /_next/static/: hashed file names (a new build = new names), so cache first.
 * - /engine/<version>/ (the analysis engine, #129): cache first, stored on first use in a cache of
 *   its own (qc-engine-<version>) that survives new builds: the files never change under a
 *   version, and 1.9 MB shouldn't be downloaded again on every deploy. Analysis then works
 *   offline. A build with another engine version deletes the old one's cache.
 * - Other files (icons, manifest): network first, the cache when offline.
 * - A new build installs in the background and WAITS: the page shows "Update available →
 *   Reload" and sends SKIP_WAITING when the player chooses. Never swapped in the middle of a game.
 * - Old builds' caches are deleted when the new build takes over.
 */
const BUILD = '__BUILD__';
const PRECACHE = __PRECACHE__;
const SHELL = `qc-shell-${BUILD}`;
const RUNTIME = `qc-runtime-${BUILD}`;
const ENGINE = `qc-engine-__ENGINE__`;
const OFFLINE = '/offline.html';

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(SHELL).then((cache) => cache.addAll(PRECACHE)));
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      const keys = await caches.keys();
      await Promise.all(
        keys
          .filter(
            (key) => key.startsWith('qc-') && key !== SHELL && key !== RUNTIME && key !== ENGINE,
          )
          .map((key) => caches.delete(key)),
      );
      await self.clients.claim();
    })(),
  );
});

self.addEventListener('message', (event) => {
  if (event.data === 'SKIP_WAITING') self.skipWaiting();
});

/** What to do with a request: 'bypass' (not ours: the network, untouched), 'page', 'static', 'engine', 'file'. */
function strategyFor(request) {
  if (request.method !== 'GET') return 'bypass';
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return 'bypass';
  const path = url.pathname;
  if (path === '/api' || path.startsWith('/api/') || path.startsWith('/ws/')) return 'bypass';
  if (path === '/sw.js') return 'bypass';
  if (request.mode === 'navigate') return 'page';
  if (path.startsWith('/_next/static/')) return 'static';
  if (path.startsWith('/engine/')) return 'engine';
  return 'file';
}
self.strategyFor = strategyFor; // for the tests

self.addEventListener('fetch', (event) => {
  const strategy = strategyFor(event.request);
  if (strategy === 'bypass') return;
  event.respondWith(respond(strategy, event.request));
});

async function respond(strategy, request) {
  if (strategy === 'page') {
    const shell = await caches.match('/index.html', { cacheName: SHELL });
    if (shell) return shell;
    try {
      return await fetch(request);
    } catch {
      return (await caches.match(OFFLINE, { cacheName: SHELL })) ?? Response.error();
    }
  }
  if (strategy === 'static' || strategy === 'engine') {
    const cached = await caches.match(request);
    if (cached) return cached;
    const response = await fetch(request);
    if (response.ok) {
      const copy = response.clone();
      caches
        .open(strategy === 'engine' ? ENGINE : RUNTIME)
        .then((cache) => cache.put(request, copy));
    }
    return response;
  }
  try {
    const response = await fetch(request);
    if (response.ok) {
      const copy = response.clone();
      caches.open(RUNTIME).then((cache) => cache.put(request, copy));
    }
    return response;
  } catch (error) {
    const cached = await caches.match(request);
    if (cached) return cached;
    throw error;
  }
}
