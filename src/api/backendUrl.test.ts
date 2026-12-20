/**
 * The game's WebSocket URL (backend #86: one connection per game, at /ws/games/<gameId>).
 * VITE_BACKEND_URL is read when the module loads, so each test imports it afresh.
 */
import { afterEach, describe, expect, it, vi } from 'vitest';

async function loadSocketUrl(backendUrl: string) {
  vi.stubEnv('VITE_BACKEND_URL', backendUrl);
  vi.resetModules();
  return (await import('./backendUrl.ts')).socketUrl;
}

afterEach(() => {
  vi.unstubAllEnvs();
});

describe('socketUrl(gameId)', () => {
  it("development (no VITE_BACKEND_URL): the page's own host, through the dev proxy", async () => {
    const socketUrl = await loadSocketUrl('');

    expect(socketUrl('AbCd2345')).toBe(`ws://${window.location.host}/ws/games/AbCd2345`);
  });

  it('production: wss:// on the backend domain (a trailing slash is ignored)', async () => {
    const socketUrl = await loadSocketUrl('https://chess-api.example.com/');

    expect(socketUrl('AbCd2345')).toBe('wss://chess-api.example.com/ws/games/AbCd2345');
  });

  it('the id is encoded, so it can only ever be one path part', async () => {
    const socketUrl = await loadSocketUrl('');

    expect(socketUrl('a/b?c')).toMatch(/\/ws\/games\/a%2Fb%3Fc$/);
  });
});
