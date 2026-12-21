/**
 * Registering the service worker and offering new builds (#68, #116): where it runs, an update
 * found now or on an earlier visit, background checks, and applying the update.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

let native = false;
vi.mock('../../shared/lib/platform.ts', () => ({ isNativeApp: () => native }));

class FakeWorker extends EventTarget {
  state = 'installing';
  postMessage = vi.fn();
  install() {
    this.state = 'installed';
    this.dispatchEvent(new Event('statechange'));
  }
}

class FakeRegistration extends EventTarget {
  waiting: FakeWorker | null = null;
  installing: FakeWorker | null = null;
  update = vi.fn(async () => {});
  find(worker: FakeWorker) {
    this.installing = worker;
    this.dispatchEvent(new Event('updatefound'));
  }
}

let registration: FakeRegistration;
let container: EventTarget & { controller: object | null; register: ReturnType<typeof vi.fn> };
const reload = vi.fn();

async function load() {
  vi.resetModules();
  return import('./serviceWorker.ts');
}

beforeEach(() => {
  native = false;
  registration = new FakeRegistration();
  container = Object.assign(new EventTarget(), {
    controller: {} as object | null,
    register: vi.fn(async () => registration),
  });
  Object.defineProperty(navigator, 'serviceWorker', { value: container, configurable: true });
  vi.stubEnv('NODE_ENV', 'production');
  vi.stubGlobal('location', { protocol: 'https:', hostname: 'chess.quadtekk.in', reload });
  reload.mockClear();
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  delete (navigator as { serviceWorker?: unknown }).serviceWorker;
});

describe('where the service worker is used', () => {
  it('the website in production over HTTPS (or on localhost)', async () => {
    const sw = await load();
    expect(sw.canUseServiceWorker()).toBe(true);
    vi.stubGlobal('location', { protocol: 'http:', hostname: 'localhost' });
    expect(sw.canUseServiceWorker()).toBe(true);
    vi.stubGlobal('location', { protocol: 'http:', hostname: '127.0.0.1' });
    expect(sw.canUseServiceWorker()).toBe(true);
  });

  it('never over plain http elsewhere, in development, in the Android app or without support', async () => {
    const sw = await load();
    vi.stubGlobal('location', { protocol: 'http:', hostname: 'example.com' });
    expect(sw.canUseServiceWorker()).toBe(false);

    vi.stubGlobal('location', { protocol: 'https:', hostname: 'chess.quadtekk.in' });
    vi.stubEnv('NODE_ENV', 'development');
    expect(sw.canUseServiceWorker()).toBe(false);

    vi.stubEnv('NODE_ENV', 'production');
    native = true;
    expect(sw.canUseServiceWorker()).toBe(false);

    native = false;
    delete (navigator as { serviceWorker?: unknown }).serviceWorker;
    expect(sw.canUseServiceWorker()).toBe(false);
  });

  it('registers /sw.js only where it is used', async () => {
    const sw = await load();
    native = true;
    await sw.registerServiceWorker();
    expect(container.register).not.toHaveBeenCalled();
    native = false;
    await sw.registerServiceWorker();
    expect(container.register).toHaveBeenCalledWith('/sw.js');
  });
});

describe('new builds', () => {
  it('a build downloaded on an earlier visit is offered right away', async () => {
    registration.waiting = new FakeWorker();
    const sw = await load();
    const ready = vi.fn();
    sw.onUpdateReady(ready);
    await sw.registerServiceWorker();
    expect(sw.updateReady()).toBe(true);
    expect(ready).toHaveBeenCalledOnce();
  });

  it('the very first install is not an update', async () => {
    container.controller = null;
    registration.waiting = new FakeWorker();
    const sw = await load();
    await sw.registerServiceWorker();
    const worker = new FakeWorker();
    registration.find(worker);
    worker.install();
    expect(sw.updateReady()).toBe(false);
  });

  it('a build found while open is offered once installed, once', async () => {
    const sw = await load();
    const ready = vi.fn();
    const stop = sw.onUpdateReady(ready);
    await sw.registerServiceWorker();

    const worker = new FakeWorker();
    registration.find(worker);
    expect(sw.updateReady()).toBe(false); // still installing
    worker.install();
    worker.install(); // the same worker again: no second notice
    expect(sw.updateReady()).toBe(true);
    expect(ready).toHaveBeenCalledOnce();

    stop();
    const next = new FakeWorker();
    registration.find(next);
    next.install();
    expect(ready).toHaveBeenCalledOnce(); // unsubscribed
  });

  it('an update found with nothing installing is ignored', async () => {
    const sw = await load();
    await sw.registerServiceWorker();
    registration.dispatchEvent(new Event('updatefound'));
    expect(sw.updateReady()).toBe(false);
  });

  it('checks for a new deploy every 30 minutes and when the app comes back', async () => {
    vi.useFakeTimers();
    const sw = await load();
    await sw.registerServiceWorker();
    vi.advanceTimersByTime(sw.UPDATE_CHECK_MS);
    expect(registration.update).toHaveBeenCalledTimes(1);

    const visibility = vi.spyOn(document, 'visibilityState', 'get');
    visibility.mockReturnValue('hidden');
    document.dispatchEvent(new Event('visibilitychange'));
    expect(registration.update).toHaveBeenCalledTimes(1);
    visibility.mockReturnValue('visible');
    document.dispatchEvent(new Event('visibilitychange'));
    expect(registration.update).toHaveBeenCalledTimes(2);
    visibility.mockRestore();
  });

  it('a failed check (offline) is ignored', async () => {
    vi.useFakeTimers();
    registration.update.mockRejectedValue(new Error('offline'));
    const sw = await load();
    await sw.registerServiceWorker();
    expect(() => vi.advanceTimersByTime(sw.UPDATE_CHECK_MS)).not.toThrow();
  });
});

describe('applying an update', () => {
  it('nothing waiting: just reloads', async () => {
    const sw = await load();
    sw.applyUpdate();
    expect(reload).toHaveBeenCalledOnce();
  });

  it('asks the new worker to take over, then reloads once when it does', async () => {
    const worker = new FakeWorker();
    registration.waiting = worker;
    const sw = await load();
    await sw.registerServiceWorker();

    sw.applyUpdate();
    expect(worker.postMessage).toHaveBeenCalledWith('SKIP_WAITING');
    expect(reload).not.toHaveBeenCalled();
    container.dispatchEvent(new Event('controllerchange'));
    container.dispatchEvent(new Event('controllerchange'));
    expect(reload).toHaveBeenCalledOnce();
  });

  it('resetServiceWorkerState forgets the waiting build and the listeners', async () => {
    registration.waiting = new FakeWorker();
    const sw = await load();
    const ready = vi.fn();
    sw.onUpdateReady(ready);
    await sw.registerServiceWorker();
    sw.resetServiceWorkerState();
    expect(sw.updateReady()).toBe(false);
    const worker = new FakeWorker();
    registration.find(worker);
    worker.install();
    expect(ready).toHaveBeenCalledOnce(); // only the first notice; the listener was cleared
  });
});
