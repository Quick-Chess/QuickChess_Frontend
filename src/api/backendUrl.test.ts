/**
 * The game's WebSocket URL (backend #86: one connection per game, at /ws/games/<gameId>).
 * NEXT_PUBLIC_BACKEND_URL is read when the module loads, so each test imports it afresh.
 */
import { afterEach, describe, expect, it, vi } from 'vitest';

async function loadBackendUrl(backendUrl: string) {
  vi.stubEnv('NEXT_PUBLIC_BACKEND_URL', backendUrl);
  vi.resetModules();
  return import('./backendUrl.ts');
}

afterEach(() => {
  vi.unstubAllEnvs();
});

describe('socketUrl(gameId)', () => {
  it('development (no NEXT_PUBLIC_BACKEND_URL): straight to the backend on port 3000', async () => {
    const { socketUrl } = await loadBackendUrl('');

    expect(socketUrl('AbCd2345')).toBe(`ws://${window.location.hostname}:3000/ws/games/AbCd2345`);
  });

  it('production: wss:// on the backend domain (a trailing slash is ignored)', async () => {
    const { socketUrl } = await loadBackendUrl('https://chess-api.example.com/');

    expect(socketUrl('AbCd2345')).toBe('wss://chess-api.example.com/ws/games/AbCd2345');
  });

  it('the id is encoded, so it can only ever be one path part', async () => {
    const { socketUrl } = await loadBackendUrl('');

    expect(socketUrl('a/b?c')).toMatch(/\/ws\/games\/a%2Fb%3Fc$/);
  });
});

describe('apiUrl(path)', () => {
  it('development: /api on the same address (the dev server forwards it)', async () => {
    const { apiUrl } = await loadBackendUrl('');

    expect(apiUrl('/games/abc')).toBe('/api/games/abc');
  });

  it('production: the backend domain, without /api', async () => {
    const { apiUrl } = await loadBackendUrl('https://chess-api.example.com');

    expect(apiUrl('/games/abc')).toBe('https://chess-api.example.com/games/abc');
  });
});
