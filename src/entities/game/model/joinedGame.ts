/**
 * A game joined somewhere else in the app (the lobby's "Join a game"), handed to the game page
 * in the router state, so the game is joined only once (GitHub issue #49).
 *
 * The lobby joins over HTTP first, so errors (no such game, game full) show in the lobby; the game
 * page then uses that answer instead of joining again. A handed game is used only for its own id
 * and only while fresh: the router state survives a reload, and an old answer would show an old
 * position (the page then joins as usual).
 */
import { z } from 'zod';
import { gameWithColorSchema, type GameWithColor } from './game.ts';

/** How long a handed-over join answer is used (ms). */
const FRESH_MS = 30_000;

export interface JoinedGameState {
  joinedGame: { gameId: string; game: GameWithColor; at: number };
}

/** The router state that hands this join answer to /game/<gameId>. */
export function joinedGameState(gameId: string, game: GameWithColor): JoinedGameState {
  return { joinedGame: { gameId, game, at: Date.now() } };
}

const joinedGameStateSchema = z.object({
  joinedGame: z.object({ gameId: z.string(), game: gameWithColorSchema, at: z.number() }),
});

/** The join answer handed over for `gameId` in this router state, if it is there and fresh. */
export function joinedGameFrom(state: unknown, gameId: string): GameWithColor | undefined {
  const parsed = joinedGameStateSchema.safeParse(state);
  if (!parsed.success) return undefined;
  const handed = parsed.data.joinedGame;
  const age = Date.now() - handed.at;
  return handed.gameId === gameId && age >= 0 && age < FRESH_MS ? handed.game : undefined;
}
