/**
 * A line for the lobby to show once, handed over in the navigation state (frontend #202): e.g.
 * "Search cancelled." after Cancel on a waiting game.
 */
export interface LobbyNoticeState {
  lobbyNotice: string;
}

export function lobbyNoticeState(notice: string): LobbyNoticeState {
  return { lobbyNotice: notice };
}

/** The notice from `location.state` (anything else → none). */
export function lobbyNoticeFrom(state: unknown): string | undefined {
  if (typeof state !== 'object' || state === null || !('lobbyNotice' in state)) return undefined;
  const notice = (state as { lobbyNotice: unknown }).lobbyNotice;
  return typeof notice === 'string' ? notice : undefined;
}
