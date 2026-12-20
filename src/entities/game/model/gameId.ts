/**
 * Game ids: the one place that knows their format (same characters as the backend's ids, with
 * no look-alikes such as 0/O, 1/l/I).
 */
export const GAME_ID_PATTERN = '[23456789A-HJ-NP-Za-km-z]{8}';
const GAME_ID = new RegExp(`^${GAME_ID_PATTERN}$`);

/** Whether `text` is a well-formed game id. */
export function isGameId(text: string): boolean {
  return GAME_ID.test(text);
}

/**
 * The game id in what the user typed or pasted: the id itself, or a whole game link
 * (http://localhost:5173/game/AbCd2345). Undefined if there is none.
 */
export function extractGameId(input: string): string | undefined {
  const text = input.trim();
  const fromLink = /\/game\/([^/?#\s]+)/.exec(text)?.[1];
  const candidate = fromLink ?? text;
  return isGameId(candidate) ? candidate : undefined;
}
