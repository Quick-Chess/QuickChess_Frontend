/**
 * Finished, saved games and an account's record (zod schemas). Mirrors the backend's
 * past-games types.
 */
import { z } from 'zod';
import { isoDateSchema, playerSchema } from '../../player/model/player.ts';
import { colorSchema, gameResultSchema, playedMoveSchema, timeControlSchema } from './game.ts';

/** A game's result from your side. */
export const outcomeSchema = z.enum(['win', 'loss', 'draw']);
export type Outcome = z.infer<typeof outcomeSchema>;

/** The Past games filter. */
export const resultFilterSchema = z.enum(['all', 'win', 'loss', 'draw']);
export type ResultFilter = z.infer<typeof resultFilterSchema>;

/** GET /me/past-games: one finished game, from your side. */
export const pastGameSummarySchema = z.object({
  gameId: z.string(),
  yourColor: colorSchema,
  opponent: playerSchema,
  result: gameResultSchema,
  outcome: outcomeSchema,
  movesPlayed: z.number().int(),
  endedAt: isoDateSchema,
});
export type PastGameSummary = z.infer<typeof pastGameSummarySchema>;

/** GET /me/past-games: one page (20 games), newest first. */
export const pastGamesPageSchema = z.object({
  games: z.array(pastGameSummarySchema),
  /** 1-based. */
  page: z.number().int(),
  pageSize: z.number().int(),
  total: z.number().int(),
  totalPages: z.number().int(),
});
export type PastGamesPage = z.infer<typeof pastGamesPageSchema>;

/** GET /me/past-games/:id: a saved game with its moves, for the replay. */
export const pastGameSchema = z.object({
  gameId: z.string(),
  white: playerSchema,
  black: playerSchema,
  yourColor: colorSchema,
  result: gameResultSchema,
  outcome: outcomeSchema,
  timeControl: timeControlSchema,
  /** The clocks when the game ended. */
  finalClock: z.object({ whiteMs: z.number(), blackMs: z.number() }),
  finalFen: z.string(),
  movesPlayed: z.number().int(),
  moves: z.array(playedMoveSchema),
  rematchOf: z.string().nullable(),
  createdAt: isoDateSchema,
  startedAt: isoDateSchema,
  endedAt: isoDateSchema,
});
export type PastGame = z.infer<typeof pastGameSchema>;

/** GET /me/stats: an account's results over its saved games. */
export const playerStatsSchema = z.object({
  played: z.number().int(),
  wins: z.number().int(),
  losses: z.number().int(),
  draws: z.number().int(),
});
export type PlayerStats = z.infer<typeof playerStatsSchema>;
