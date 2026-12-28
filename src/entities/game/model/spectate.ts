/**
 * The Spectate list (Quick-Chess/QuickChess_Backend#243): live games anyone signed in may watch,
 * as tiles. No moves or clocks: opening one (as a spectator) brings the game.
 */
import { z } from 'zod';
import { isoDateSchema, playerSchema } from '../../player/model/player.ts';
import { botViewSchema, timeControlSchema } from './game.ts';

export const spectateTileSchema = z.object({
  gameId: z.string(),
  /** 'active': being played; 'waiting': a game by link waiting for its second player. */
  status: z.enum(['waiting', 'active']),
  /** null: an empty seat (waiting), or the computer's seat (see `bot`). */
  white: playerSchema.nullable(),
  black: playerSchema.nullable(),
  /** A game against the computer ("vs computer"); null between two people. */
  bot: botViewSchema.nullable(),
  timeControl: timeControlSchema,
  /** Moves played so far. */
  moves: z.number().int(),
  /** People watching it now. */
  spectators: z.number().int(),
  createdAt: isoDateSchema,
  startedAt: isoDateSchema.nullable(),
});
export type SpectateTile = z.infer<typeof spectateTileSchema>;

export const spectateListSchema = z.object({ games: z.array(spectateTileSchema) });
export type SpectateList = z.infer<typeof spectateListSchema>;

/**
 * "Watch it" handed to /game/<id> in the router state (frontend #203): the page connects as a
 * spectator at once, even a game still waiting for its second player (whose link would ask
 * "Join this game?"): the Spectate button was the choice.
 */
export interface WatchGameState {
  watchGame: string;
}

export function watchGameState(gameId: string): WatchGameState {
  return { watchGame: gameId };
}

/** Whether this router state asks to watch `gameId`. */
export function wantsToWatch(state: unknown, gameId: string): boolean {
  return (
    typeof state === 'object' &&
    state !== null &&
    'watchGame' in state &&
    (state as { watchGame: unknown }).watchGame === gameId
  );
}
