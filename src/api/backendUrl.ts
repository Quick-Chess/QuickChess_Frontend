/**
 * Where the backend is.
 *
 * VITE_BACKEND_URL unset (development): same address as the page. Vite's dev proxy forwards
 *   /api/<path> → http://localhost:3000/<path> and /ws/... → ws://localhost:3000/ws/...
 *   (vite.config.ts).
 * VITE_BACKEND_URL set (production), e.g. https://chess-api.example.com: requests go straight
 *   to that domain, without the /api prefix; the WebSocket uses wss:// on it.
 *
 * Vite writes the value into the built files, so it is set when running `npm run build`,
 * not when the site is served.
 */
const BACKEND_URL = import.meta.env.VITE_BACKEND_URL?.trim().replace(/\/+$/, '') || undefined;

/** The full URL for a backend HTTP path such as "/games/abc". */
export function apiUrl(path: string): string {
  return BACKEND_URL ? `${BACKEND_URL}${path}` : `/api${path}`;
}

/**
 * The WebSocket URL for one game: one connection = your seat in that game
 * (…/ws/games/<gameId>; backend issue #86).
 */
export function socketUrl(gameId: string): string {
  const path = `/ws/games/${encodeURIComponent(gameId)}`;
  if (BACKEND_URL) return `${BACKEND_URL.replace(/^http/, 'ws')}${path}`;
  const scheme = window.location.protocol === 'https:' ? 'wss' : 'ws';
  return `${scheme}://${window.location.host}${path}`;
}
