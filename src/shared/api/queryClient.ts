/**
 * TanStack Query settings for the app (server data: loading, caching, retries).
 *
 * - Retries: queries are retried (twice) only when the server couldn't be reached or answered
 *   5xx; a 4xx or a wrong answer won't change by asking again. Mutations are never repeated
 *   automatically (a POST might have worked the first time).
 * - A rejected session (401) from any query or mutation is reported (sessionEvents.ts), and the
 *   session sends the player to the login screen.
 */
import { MutationCache, QueryCache, QueryClient } from '@tanstack/react-query';
import { ApiError, isSessionRejected } from './ApiError.ts';
import { reportSessionRejected } from './sessionEvents.ts';

const MAX_RETRIES = 2;

export function shouldRetry(failureCount: number, error: unknown): boolean {
  if (failureCount >= MAX_RETRIES) return false;
  if (!(error instanceof ApiError)) return false;
  return error.code === 'NETWORK_ERROR' || error.status >= 500;
}

function onError(error: unknown) {
  if (isSessionRejected(error)) reportSessionRejected(error);
}

export function createQueryClient(): QueryClient {
  return new QueryClient({
    queryCache: new QueryCache({ onError }),
    mutationCache: new MutationCache({ onError }),
    defaultOptions: {
      queries: { retry: shouldRetry, staleTime: 30_000, refetchOnWindowFocus: false },
      mutations: { retry: false },
    },
  });
}
