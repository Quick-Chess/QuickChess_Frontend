/** TanStack Query keys for game data, in one place (so invalidating is never guesswork). */
import type { OpponentFilter, ResultFilter, StatsOpponent } from '../model/pastGame.ts';

export const gameKeys = {
  all: ['games'] as const,
  current: () => [...gameKeys.all, 'current'] as const,
  pastList: (filter: { result: ResultFilter; page: number; opponent?: OpponentFilter }) =>
    [
      ...gameKeys.all,
      'past',
      'list',
      { result: filter.result, opponent: filter.opponent ?? 'all', page: filter.page },
    ] as const,
  past: (gameId: string) => [...gameKeys.all, 'past', gameId] as const,
  /** The Spectate list (#203), with or without the waiting games. */
  spectate: (waiting: boolean) => [...gameKeys.all, 'spectate', { waiting }] as const,
  /** Every record (people and computer): `stats()` as a prefix matches both. */
  stats: (opponent?: StatsOpponent) =>
    opponent
      ? ([...gameKeys.all, 'stats', opponent] as const)
      : ([...gameKeys.all, 'stats'] as const),
};

/** Public replays and profiles (#182). A username is keyed in lower case: any case finds it. */
export const playerKeys = {
  all: ['players'] as const,
  publicGame: (gameId: string) => [...playerKeys.all, 'public-game', gameId] as const,
  profile: (username: string) => [...playerKeys.all, username.toLowerCase(), 'profile'] as const,
  publicGames: (username: string) =>
    [...playerKeys.all, username.toLowerCase(), 'public-games'] as const,
};

/** TanStack Query keys for the computer opponent (#58). */
export const botKeys = {
  all: ['bots'] as const,
  catalog: () => [...botKeys.all, 'catalog'] as const,
};
