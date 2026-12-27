/**
 * Public replays and player profiles (Quick-Chess/QuickChess_Backend#202), for anyone signed in.
 * Every answer is checked against its schema.
 */
import { apiClient } from '../../../shared/api/instance.ts';
import {
  playerProfileSchema,
  publicGameSchema,
  publicGamesPageSchema,
  type PlayerProfile,
  type PublicGame,
  type PublicGamesPage,
} from '../model/publicGame.ts';

const part = (value: string) => encodeURIComponent(value);

/** Rows in the first page of a profile's games, and in each "Load more". */
export const PUBLIC_GAMES_PAGE_SIZE = 20;

export const playersApi = {
  /**
   * A public game's replay, or one you played (`youPlayed`). 404 GAME_NOT_FOUND: unknown, or
   * someone else's private game (the same answer, so nothing is given away).
   */
  publicGame(gameId: string): Promise<PublicGame> {
    return apiClient.get(`/public-games/${part(gameId)}`, { schema: publicGameSchema });
  },

  /** A player's profile, any case. 404 PLAYER_NOT_FOUND: unknown or banned. */
  profile(username: string): Promise<PlayerProfile> {
    return apiClient.get(`/players/${part(username)}`, { schema: playerProfileSchema });
  },

  /** A page of a player's public games, newest first; pass `nextCursor` back for the next. */
  publicGames(username: string, cursor?: string): Promise<PublicGamesPage> {
    const query = new URLSearchParams({ limit: String(PUBLIC_GAMES_PAGE_SIZE) });
    if (cursor) query.set('cursor', cursor);
    return apiClient.get(`/players/${part(username)}/public-games?${query.toString()}`, {
      schema: publicGamesPageSchema,
    });
  },
};
