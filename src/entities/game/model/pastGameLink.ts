/**
 * The link to a saved game's page (/past-games/:gameId), and the router state saying the game has
 * only just ended (Quick-Chess/QuickChess_Backend#177). A finished game is read only from the
 * database, and the backend saves it in the background, so right after the end the page may find
 * it missing: with this state it asks once more before saying "Game not found".
 */
export function pastGameLink(gameId: string): string {
  return `/past-games/${encodeURIComponent(gameId)}`;
}

export interface JustFinishedState {
  justFinished: true;
}

export const JUST_FINISHED: JustFinishedState = { justFinished: true };

/** Whether router state is JUST_FINISHED. */
export function isJustFinished(state: unknown): boolean {
  return (
    typeof state === 'object' &&
    state !== null &&
    (state as Partial<JustFinishedState>).justFinished === true
  );
}
