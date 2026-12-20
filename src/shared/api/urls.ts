/**
 * Where the backend is.
 *
 * NEXT_PUBLIC_BACKEND_URL unset (development, `npm run dev`):
 *   HTTP: /api/<path> on the page's own address; the Next.js dev server forwards it to
 *     http://localhost:3000/<path> (next.config.ts).
 *   WebSocket: straight to port 3000 on the same machine (ws://localhost:3000/ws/...), because
 *     Next.js can't proxy WebSocket connections. The session cookie still goes along: cookies
 *     ignore the port, and the backend's dev CORS_ORIGINS allows this page.
 * NEXT_PUBLIC_BACKEND_URL set (production), e.g. https://chess-api.example.com: requests go
 *   straight to that domain, without the /api prefix; the WebSocket uses wss:// on it.
 *
 * Next.js writes the value into the built files, so it is set when running `npm run build`,
 * not when the site is served (src/shared/config/env.ts).
 */
import { env } from '../config/env.ts';

const BACKEND_URL = env.backendUrl;

/** The backend's port in development (its README: PORT=3000). */
const DEV_BACKEND_PORT = 3000;

/** The full URL for a backend HTTP path such as "/games/abc". */
export function apiUrl(path: string): string {
  return BACKEND_URL ? `${BACKEND_URL}${path}` : `/api${path}`;
}

/**
 * The WebSocket URL for one game: one connection = your seat in that game
 * (…/ws/games/<gameId>; backend issue #86).
 */
export function socketUrl(gameId: string, params: Record<string, string> = {}): string {
  const query = new URLSearchParams(params).toString();
  const path = `/ws/games/${encodeURIComponent(gameId)}${query ? `?${query}` : ''}`;
  if (BACKEND_URL) return `${BACKEND_URL.replace(/^http/, 'ws')}${path}`;
  return `ws://${window.location.hostname}:${DEV_BACKEND_PORT}${path}`;
}
