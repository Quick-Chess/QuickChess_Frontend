/**
 * Game calls to the backend, as the current player (the browser sends the session cookie).
 */
import { api } from './http.ts';
import type {
  ColorChoice,
  GameSummary,
  GameWithColor,
  PastGame,
  PastGamesPage,
  PlayerStats,
  ResultFilter,
} from './types.ts';

/** Create a game with yourself in the chosen seat. */
export function createGame(color: ColorChoice): Promise<GameWithColor> {
  return api<GameWithColor>('POST', '/games', { body: { color } });
}

/**
 * Take the empty seat. Harmless if you are already in the game (the creator opening their own
 * link, a refresh): the game comes back unchanged with your color.
 */
export function joinGame(gameId: string): Promise<GameWithColor> {
  return api<GameWithColor>('POST', `/games/${encodeURIComponent(gameId)}/join`);
}

/**
 * Cancel your game while nobody has joined it (you're leaving the page). Its link stops
 * working. ApiError GAME_NOT_WAITING if the opponent joined in the meantime.
 */
export function cancelGame(gameId: string): Promise<void> {
  return api<void>('DELETE', `/games/${encodeURIComponent(gameId)}`);
}

// Same characters as the backend's game ids (no look-alikes such as 0/O, 1/l/I).
export const GAME_ID_PATTERN = '[23456789A-HJ-NP-Za-km-z]{8}';
const GAME_ID = new RegExp(GAME_ID_PATTERN);

/**
 * The game id in what the user typed or pasted: the id itself, or a whole game link
 * (http://localhost:5173/game/AbCd2345). Undefined if there is none.
 */
export function extractGameId(input: string): string | undefined {
  const text = input.trim();
  const fromLink = /\/game\/([^/?#\s]+)/.exec(text)?.[1];
  const candidate = fromLink ?? text;
  return candidate.length === 8 && GAME_ID.test(candidate) ? candidate : undefined;
}

/** Turn a game error code into a sentence for the player. */
export function gameErrorMessage(code: string, fallback: string): string {
  switch (code) {
    case 'GAME_NOT_FOUND':
      return 'No live game with this ID.';
    case 'GAME_FULL':
      return 'This game already has two players.';
    default:
      return fallback;
  }
}

/** Your games waiting for an opponent or in progress, newest first. */
export function listMyCurrentGames(): Promise<GameSummary[]> {
  return api<GameSummary[]>('GET', '/me/games');
}

/** One page of your finished games (accounts only), newest first. */
export function listPastGames(options: {
  result: ResultFilter;
  page: number;
}): Promise<PastGamesPage> {
  const query = new URLSearchParams({ result: options.result, page: String(options.page) });
  return api<PastGamesPage>('GET', `/me/past-games?${query.toString()}`);
}

/** One of your finished games with its moves (accounts only; 404 if you didn't play in it). */
export function getPastGame(gameId: string): Promise<PastGame> {
  return api<PastGame>('GET', `/me/past-games/${encodeURIComponent(gameId)}`);
}

/** Your wins / losses / draws over your saved games. */
export function getMyStats(): Promise<PlayerStats> {
  return api<PlayerStats>('GET', '/me/stats');
}
