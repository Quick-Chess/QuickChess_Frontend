/**
 * Game calls to the backend, as the current player (the browser sends the session cookie).
 * Every answer is checked against its schema (entities/game/model).
 */
import { z } from 'zod';
import { apiClient } from '../../../shared/api/instance.ts';
import {
  gameSummarySchema,
  gameWithColorSchema,
  type ColorChoice,
  type GameSummary,
  type GameWithColor,
} from '../model/game.ts';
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
  /** Create a game with yourself in the chosen seat. */
  create(color: ColorChoice): Promise<GameWithColor> {
    return apiClient.post('/games', { body: { color }, schema: gameWithColorSchema });
  },

  /**
   * Take the empty seat. Harmless if you are already in the game (the creator opening their
   * own link, a refresh): the game comes back unchanged with your color.
   */
  join(gameId: string): Promise<GameWithColor> {
    return apiClient.post(`/games/${id(gameId)}/join`, { schema: gameWithColorSchema });
  },

  /**
   * Cancel your game while nobody has joined it (you're leaving the page). Its link stops
   * working. ApiError GAME_NOT_WAITING if the opponent joined in the meantime.
   */
  cancel(gameId: string): Promise<void> {
    return apiClient.delete(`/games/${id(gameId)}`);
  },

  /** Your games waiting for an opponent or in progress, newest first. */
  currentGames(): Promise<GameSummary[]> {
    return apiClient.get('/me/games', { schema: z.array(gameSummarySchema) });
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
