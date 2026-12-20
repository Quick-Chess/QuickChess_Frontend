/**
 * The real service worker (scripts/pwa/sw.template.js, #68), run against a fake browser: what is
 * cached, what never is (the API, the WebSocket, other sites), and how a new build waits.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { shellFiles } from '../../../scripts/make-service-worker.mjs';

const ORIGIN = 'https://chess.quadtekk.in';
const template = readFileSync(join(process.cwd(), 'scripts/pwa/sw.template.js'), 'utf8');

type Handler = (event: Record<string, unknown>) => void;

function load(build = 'b1', precache = ['/index.html', '/offline.html']) {
  const handlers: Record<string, Handler> = {};
  const stores = new Map<string, Map<string, Response>>();
  const caches = {
    open: vi.fn(async (name: string) => {
      if (!stores.has(name)) stores.set(name, new Map());
      const store = stores.get(name)!;
      return {
        addAll: async (urls: string[]) => {
          for (const url of urls) store.set(url, new Response(`cached ${url}`));
        },
        put: async (request: Request | string, response: Response) => {
          store.set(
            typeof request === 'string' ? request : new URL(request.url).pathname,
            response,
          );
        },
      };
    }),
    match: vi.fn(async (request: Request | string, options?: { cacheName?: string }) => {
      const key = typeof request === 'string' ? request : new URL(request.url).pathname;
      for (const [name, store] of stores) {
        if (options?.cacheName && name !== options.cacheName) continue;
        const hit = store.get(key);
        if (hit) return hit.clone();
      }
      return undefined;
    }),
    keys: vi.fn(async () => [...stores.keys()]),
    delete: vi.fn(async (name: string) => stores.delete(name)),
  };
  const self = {
    location: new URL(ORIGIN),
    addEventListener: (type: string, handler: Handler) => (handlers[type] = handler),
    skipWaiting: vi.fn(),
    clients: { claim: vi.fn(async () => {}) },
    strategyFor: undefined as unknown as (request: Request) => string,
  };
  const network = vi.fn(async (_request: Request) => new Response('from network'));
  const code = template
    .replace('__BUILD__', build)
    .replace('__PRECACHE__', JSON.stringify(precache));
  new Function('self', 'caches', 'fetch', code)(self, caches, network);
  return { self, handlers, caches, stores, network };
}

function request(path: string, init: RequestInit & { mode?: RequestMode } = {}) {
  const { mode, ...rest } = init;
  const req = new Request(path.startsWith('http') ? path : `${ORIGIN}${path}`, rest);
  if (mode === 'navigate') Object.defineProperty(req, 'mode', { value: 'navigate' });
  return req;
}

/** Runs the fetch handler: the response it chose, or undefined if it let the request through. */
async function fetchVia(handlers: Record<string, Handler>, req: Request) {
  let responded: Promise<Response> | undefined;
  handlers.fetch!({ request: req, respondWith: (p: Promise<Response>) => (responded = p) });
  return responded ? await responded : undefined;
}

async function install(handlers: Record<string, Handler>) {
  let done: Promise<unknown> | undefined;
  handlers.install!({ waitUntil: (p: Promise<unknown>) => (done = p) });
  await done;
}

describe('service worker cache rules (#68)', () => {
  let sw: ReturnType<typeof load>;
  beforeEach(() => {
    sw = load();
  });

  it('never touches the API, the WebSocket, other sites or anything but GET', () => {
    const { strategyFor } = sw.self;
    expect(strategyFor(request('https://chess-api.quadtekk.in/me'))).toBe('bypass');
    expect(strategyFor(request('/api/games'))).toBe('bypass');
    expect(strategyFor(request('/ws/games/abc'))).toBe('bypass');
    expect(strategyFor(request('https://api.github.com/repos/x/releases/latest'))).toBe('bypass');
    expect(strategyFor(request('/lobby', { method: 'POST', body: 'x' }))).toBe('bypass');
    expect(strategyFor(request('/sw.js'))).toBe('bypass');
  });

  it('API requests reach the network and are never stored', async () => {
    await install(sw.handlers);
    const response = await fetchVia(sw.handlers, request('https://chess-api.quadtekk.in/me'));
    expect(response).toBeUndefined(); // not answered by the worker at all
    const stored = [...sw.stores.values()].flatMap((store) => [...store.keys()]);
    expect(stored.some((key) => key.includes('me'))).toBe(false);
  });

  it('any page opens from the cached app shell, instantly and offline', async () => {
    await install(sw.handlers);
    sw.network.mockRejectedValue(new TypeError('offline'));
    const response = await fetchVia(sw.handlers, request('/game/AbCd2345', { mode: 'navigate' }));
    expect(await response!.text()).toBe('cached /index.html');
  });

  it('no shell yet and no network: the offline page', async () => {
    sw = load('b1', ['/offline.html']);
    await install(sw.handlers);
    sw.network.mockRejectedValue(new TypeError('offline'));
    const response = await fetchVia(sw.handlers, request('/lobby', { mode: 'navigate' }));
    expect(await response!.text()).toBe('cached /offline.html');
  });

  it('/_next/static files: cache first, stored after the first download', async () => {
    const first = await fetchVia(sw.handlers, request('/_next/static/chunks/a1.js'));
    expect(await first!.text()).toBe('from network');
    await vi.waitFor(() => expect([...sw.stores.keys()]).toContain('qc-runtime-b1'));
    sw.network.mockClear();
    await fetchVia(sw.handlers, request('/_next/static/chunks/a1.js'));
    expect(sw.network).not.toHaveBeenCalled();
  });

  it('a new build waits for SKIP_WAITING, then deletes the old caches', async () => {
    await install(sw.handlers);
    const next = load('b2');
    for (const [name, store] of sw.stores) next.stores.set(name, store); // same browser
    await install(next.handlers);
    expect(next.self.skipWaiting).not.toHaveBeenCalled();

    next.handlers.message!({ data: 'SKIP_WAITING' });
    expect(next.self.skipWaiting).toHaveBeenCalled();

    let done: Promise<unknown> | undefined;
    next.handlers.activate!({ waitUntil: (p: Promise<unknown>) => (done = p) });
    await done;
    expect([...next.stores.keys()]).toEqual(['qc-shell-b2']);
  });
});

describe('make-service-worker: the app shell', () => {
  it('lists the scripts and styles index.html loads', () => {
    const html =
      '<link rel="stylesheet" href="/_next/static/chunks/x.css"/><script src="/_next/static/chunks/a.js" async></script>' +
      '<script src="/_next/static/chunks/b.js"></script><script>inline()</script><link rel="icon" href="/favicon.svg"/>';
    expect(shellFiles(html)).toEqual([
      '/_next/static/chunks/a.js',
      '/_next/static/chunks/b.js',
      '/_next/static/chunks/x.css',
    ]);
  });
});
