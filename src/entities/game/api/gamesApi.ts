/**
 * Game calls to the backend, as the current player (the browser sends the session cookie).
 * Every answer is checked against its schema (entities/game/model).
 */
import { apiClient } from '../../../shared/api/instance.ts';
import {
  gameAccessSchema,
  gameSummarySchema,
  gameWithColorSchema,
  type ColorChoice,
  type GameAccess,
  type GameSummary,
  type GameWithColor,
  type Visibility,
} from '../model/game.ts';
import { spectateListSchema, type SpectateList } from '../model/spectate.ts';
import {
  pastGameSchema,
  pastGamesPageSchema,
  playerStatsSchema,
  type PastGame,
  type PastGamesPage,
  type OpponentFilter,
  type PlayerStats,
  type ResultFilter,
  type StatsOpponent,
} from '../model/pastGame.ts';

const id = (gameId: string) => encodeURIComponent(gameId);

export const gamesApi = {
  /**
   * Create a game with yourself in the chosen seat. `visibility` (backend #201): public games
   * can be watched live by anyone signed in with the link; it can't be changed later.
   */
  create(color: ColorChoice, visibility: Visibility = 'private'): Promise<GameWithColor> {
    return apiClient.post('/games', { body: { color, visibility }, schema: gameWithColorSchema });
  },

  /**
   * Play (Quick-Chess/QuickChess_Backend#242): matched with whoever is looking (the game is
   * active), or a new search for you (`status: 'waiting'`, `searchMsLeft`). Always public.
   * ApiError GAME_IN_PROGRESS (409): you have a game; TOO_MANY_LIVE_GAMES (503); RATE_LIMITED (429).
   */
  play(): Promise<GameWithColor> {
    return apiClient.post('/games/play', { schema: gameWithColorSchema });
  },

  /**
   * The Spectate list (Quick-Chess/QuickChess_Backend#243): live games you may watch, most watched
   * first, then (unless `waiting` is false) games waiting for their second player. At most 100.
   */
  spectateList(waiting: boolean): Promise<SpectateList> {
    return apiClient.get(`/games/spectate?waiting=${waiting}`, { schema: spectateListSchema });
  },

  /**
   * The game, by your role in it (backend #201): yours (with your colour), a preview of a waiting
   * game to join or watch, or a public game to watch. ApiError GAME_PRIVATE (403): a private game
   * being played by others; GAME_NOT_FOUND (404): no live game (an older server says 404 for
   * anyone else's game too).
   */
  get(gameId: string): Promise<GameAccess> {
    return apiClient.get(`/games/${id(gameId)}`, { schema: gameAccessSchema });
  },

  /**
   * Cancel your game while nobody has joined it (you're leaving the page). Its link stops
   * working. ApiError GAME_NOT_WAITING if the opponent joined in the meantime.
   */
  cancel(gameId: string): Promise<void> {
    return apiClient.delete(`/games/${id(gameId)}`);
  },

  /**
   * Your game waiting for an opponent or in progress, or null: one at most (backend #175, one
   * game per player).
   */
  currentGame(): Promise<GameSummary | null> {
    return apiClient.get('/me/game', { schema: gameSummarySchema.nullable() });
  },

  /**
   * One page of your finished games (accounts only), newest first. `opponent`: everyone
   * (default), people, or the computer.
   */
  pastGames(options: {
    result: ResultFilter;
    page: number;
    opponent?: OpponentFilter;
  }): Promise<PastGamesPage> {
    const query = new URLSearchParams({
      result: options.result,
      opponent: options.opponent ?? 'all',
      page: String(options.page),
    });
    return apiClient.get(`/me/past-games?${query.toString()}`, { schema: pastGamesPageSchema });
  },

  /** One of your finished games with its moves (404 if you didn't play in it). */
  pastGame(gameId: string): Promise<PastGame> {
    return apiClient.get(`/me/past-games/${id(gameId)}`, { schema: pastGameSchema });
  },

  /**
   * Your wins / losses / draws over your saved games, against people (default) or the computer.
   * Aborted and assisted games don't count.
   */
  stats(opponent: StatsOpponent = 'human'): Promise<PlayerStats> {
    return apiClient.get(`/me/stats?opponent=${opponent}`, { schema: playerStatsSchema });
  },
};
