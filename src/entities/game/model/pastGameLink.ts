/**
 * The link to a saved game's page (/past-games/:gameId). A finished game is read only from the
 * database (Quick-Chess/QuickChess_Backend#177): View board and a finished game's /game/<id> open
 * this page.
 */
export function pastGameLink(gameId: string): string {
  return `/past-games/${encodeURIComponent(gameId)}`;
}

/** Its analysis on the device (#130): /past-games/:gameId/analysis. */
export function analysisLink(gameId: string): string {
  return `${pastGameLink(gameId)}/analysis`;
}

/**
 * What the game page tells the saved game's page when it sends you there (router state):
 * `endedWhileAway`, the game ended while your connection was down (#131), so the page says so.
 */
export interface PastGameState {
  endedWhileAway?: boolean;
}

/** The state above from `location.state` (anything else → nothing). */
export function readPastGameState(state: unknown): PastGameState {
  return typeof state === 'object' && state !== null && 'endedWhileAway' in state
    ? { endedWhileAway: state.endedWhileAway === true }
    : {};
}
