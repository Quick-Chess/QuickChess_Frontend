/** TanStack Query keys for game data, in one place (so invalidating is never guesswork). */
import type { ResultFilter } from '../model/pastGame.ts';

export const gameKeys = {
  all: ['games'] as const,
  current: () => [...gameKeys.all, 'current'] as const,
  pastList: (filter: { result: ResultFilter; page: number }) =>
    [...gameKeys.all, 'past', 'list', filter] as const,
  past: (gameId: string) => [...gameKeys.all, 'past', gameId] as const,
  stats: () => [...gameKeys.all, 'stats'] as const,
};
