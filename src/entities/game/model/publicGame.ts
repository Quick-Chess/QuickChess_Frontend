/**
 * Public replays and player profiles (Quick-Chess/QuickChess_Backend#202; frontend #182): zod
 * schemas mirroring the backend's PublicGame, PlayerProfile and PublicGamesPage.
 */
import { z } from 'zod';
import { isoDateSchema } from '../../player/model/player.ts';
import {
  botViewSchema,
  colorSchema,
  gameResultSchema,
  playedMoveSchema,
  timeControlSchema,
  visibilitySchema,
} from './game.ts';
import { outcomeSchema, playerStatsSchema } from './pastGame.ts';

/**
 * A player in a public replay or a profile's list: the name played under, and the username to
 * link to; null for the computer, or an account that is banned or no longer exists (no link).
 */
export const publicPlayerSchema = z.object({ name: z.string(), profile: z.string().nullable() });
export type PublicPlayer = z.infer<typeof publicPlayerSchema>;

/** GET /public-games/:id: a public game's replay, or one you played (`youPlayed`). */
export const publicGameSchema = z.object({
  gameId: z.string(),
  visibility: visibilitySchema,
  white: publicPlayerSchema,
  black: publicPlayerSchema,
  result: gameResultSchema,
  timeControl: timeControlSchema,
  finalClock: z.object({ whiteMs: z.number(), blackMs: z.number() }),
  finalFen: z.string(),
  movesPlayed: z.number().int(),
  moves: z.array(playedMoveSchema),
  bot: botViewSchema.nullable(),
  assisted: z.boolean(),
  takebacks: z.number().int(),
  hintsUsed: z.number().int(),
  /** You played it: the app opens your own Past games page (which has the analysis). */
  youPlayed: z.boolean(),
  startedAt: isoDateSchema,
  endedAt: isoDateSchema,
});
export type PublicGame = z.infer<typeof publicGameSchema>;

/** GET /players/:username: the record against people and against the computer, kept apart. */
export const playerProfileSchema = z.object({
  username: z.string(),
  joinedAt: isoDateSchema,
  stats: z.object({ human: playerStatsSchema, bot: playerStatsSchema }),
});
export type PlayerProfile = z.infer<typeof playerProfileSchema>;

/** One of a profile's public games, from that player's side. */
export const publicGameSummarySchema = z.object({
  gameId: z.string(),
  color: colorSchema,
  opponent: publicPlayerSchema,
  bot: botViewSchema.nullable(),
  result: gameResultSchema,
  outcome: outcomeSchema,
  timeControl: timeControlSchema,
  movesPlayed: z.number().int(),
  assisted: z.boolean(),
  endedAt: isoDateSchema,
});
export type PublicGameSummary = z.infer<typeof publicGameSummarySchema>;

/** GET /players/:username/public-games: newest first; `nextCursor` null on the last page. */
export const publicGamesPageSchema = z.object({
  games: z.array(publicGameSummarySchema),
  nextCursor: z.string().nullable(),
});
export type PublicGamesPage = z.infer<typeof publicGamesPageSchema>;
