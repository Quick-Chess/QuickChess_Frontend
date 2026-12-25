/**
 * Games against the computer (GitHub issue #58; backend #62, #94): the catalogue (GET /bots),
 * a request to start one (POST /games/bot) and the bot as games show it. Mirrors the backend's
 * services/bots.service.ts, validators/bots.validators.ts and game/types.ts (BotView).
 *
 * Every level, range and label comes from the server: nothing about levels is written in the app.
 */
import { z } from 'zod';
import { ApiError } from '../../../shared/api/ApiError.ts';
import { timeControlSchema, type TimeControl } from './game.ts';

export const botLevelSchema = z.object({
  level: z.number().int(),
  name: z.string(),
  /** null: full strength (no Elo limit). */
  approxElo: z.number().int().nullable(),
  description: z.string(),
});
export type BotLevel = z.infer<typeof botLevelSchema>;

/** GET /bots: everything the bot setup shows. */
export const botCatalogSchema = z.object({
  /** Can a bot game be started right now? (off, or the engine can't run → false) */
  enabled: z.boolean(),
  /** The engine's name and version, e.g. "Stockfish 17"; null when unavailable. */
  engine: z.object({ name: z.string() }).nullable(),
  levels: z.array(botLevelSchema),
  /** The custom strength's ranges; null when unavailable. */
  custom: z
    .object({
      eloMin: z.number().int(),
      eloMax: z.number().int(),
      thinkMsMin: z.number().int(),
      thinkMsMax: z.number().int(),
      thinkMsDefault: z.number().int(),
    })
    .nullable(),
  /** The time controls a bot game may use (10+0 only for now). */
  timeControls: z.array(timeControlSchema),
  /** Hints per bot game (#128, backend #142); an older server doesn't say: 3. */
  hintsPerGame: z.number().int().default(3),
});
export type BotCatalog = z.infer<typeof botCatalogSchema>;

/**
 * The time control of every bot game for now: 10 minutes each, no increment. The server
 * accepts only this one; the app sends it rather than offering a choice.
 */
export const BOT_TIME_CONTROL: TimeControl = { initialMs: 10 * 60 * 1000, incrementMs: 0 };

/** POST /games/bot: a level, or a custom Elo with an optional think time; and your colour. */
export const botGameRequestSchema = z.union([
  z.object({
    level: z.number().int().min(1),
    color: z.enum(['white', 'black', 'random']),
  }),
  z.object({
    elo: z.number().int(),
    thinkMs: z.number().int().optional(),
    color: z.enum(['white', 'black', 'random']),
  }),
]);
export type BotGameRequest = z.infer<typeof botGameRequestSchema>;

/** 409 BOT_GAME_LIMIT's details: the bot game you're already playing. */
const botGameLimitDetailsSchema = z.object({ gameId: z.string() });

/**
 * The bot game you're already playing, from a refused start (409 BOT_GAME_LIMIT), for
 * "Continue that game". Undefined for any other error, or details that don't match.
 */
export function botGameInProgress(error: unknown): string | undefined {
  if (!(error instanceof ApiError) || error.code !== 'BOT_GAME_LIMIT') return undefined;
  const details = botGameLimitDetailsSchema.safeParse(error.details);
  return details.success ? details.data.gameId : undefined;
}
