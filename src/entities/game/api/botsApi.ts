/**
 * Bot calls to the backend (GitHub issue #58; backend #62). Every answer is checked against its
 * schema (entities/game/model/bot.ts).
 */
import { apiClient } from '../../../shared/api/instance.ts';
import {
  BOT_TIME_CONTROL,
  botCatalogSchema,
  type BotCatalog,
  type BotGameRequest,
} from '../model/bot.ts';
import { gameWithColorSchema, type GameWithColor } from '../model/game.ts';

export const botsApi = {
  /** What the bot setup shows: on or off, the engine, levels, custom ranges, time controls. */
  catalog(): Promise<BotCatalog> {
    return apiClient.get('/bots', { schema: botCatalogSchema });
  },

  /**
   * Start a game against the computer: active at once (if the bot is White, its first move
   * follows on its own). Always 10+0 for now (BOT_TIME_CONTROL).
   * ApiError: VALIDATION_ERROR, GAME_IN_PROGRESS (you already have a game: gameInProgress),
   * RATE_LIMITED, BOT_UNAVAILABLE, BOT_BUSY (retryAfterSeconds), TOO_MANY_LIVE_GAMES (no wait).
   */
  createGame(request: BotGameRequest): Promise<GameWithColor> {
    return apiClient.post('/games/bot', {
      body: { ...request, timeControl: BOT_TIME_CONTROL },
      schema: gameWithColorSchema,
    });
  },
};
