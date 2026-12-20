import { describe, expect, it, vi } from 'vitest';
import { ApiError } from './ApiError.ts';
import { createQueryClient, shouldRetry } from './queryClient.ts';
import { onSessionRejected } from './sessionEvents.ts';

describe('shouldRetry', () => {
  it('retries (twice) only when the server was unreachable or failed', () => {
    const network = new ApiError(0, 'NETWORK_ERROR', 'x');
    expect(shouldRetry(0, network)).toBe(true);
    expect(shouldRetry(1, new ApiError(503, 'SERVICE_UNAVAILABLE', 'x'))).toBe(true);
    expect(shouldRetry(2, network)).toBe(false);
  });

  it('never retries a 4xx, a wrong answer or a bug', () => {
    expect(shouldRetry(0, new ApiError(404, 'GAME_NOT_FOUND', 'x'))).toBe(false);
    expect(shouldRetry(0, new ApiError(401, 'TOKEN_INVALID', 'x'))).toBe(false);
    expect(shouldRetry(0, new ApiError(200, 'INVALID_RESPONSE', 'x'))).toBe(false);
    expect(shouldRetry(0, new TypeError('bug'))).toBe(false);
  });
});

describe('createQueryClient', () => {
  it('a 401 from a query or a mutation reports a rejected session', async () => {
    const queryClient = createQueryClient();
    const rejected = vi.fn();
    const stop = onSessionRejected(rejected);

    await queryClient
      .fetchQuery({
        queryKey: ['me'],
        queryFn: () => Promise.reject(new ApiError(401, 'TOKEN_INVALID', 'x')),
      })
      .catch(() => undefined);
    await queryClient
      .getMutationCache()
      .build(queryClient, {
        mutationFn: () => Promise.reject(new ApiError(401, 'TOKEN_INVALID', 'x')),
      })
      .execute(undefined)
      .catch(() => undefined);
    await queryClient
      .fetchQuery({
        queryKey: ['other'],
        queryFn: () => Promise.reject(new ApiError(404, 'GAME_NOT_FOUND', 'x')),
      })
      .catch(() => undefined);

    expect(rejected).toHaveBeenCalledTimes(2);
    stop();
  });

  it('mutations are never repeated automatically', () => {
    expect(createQueryClient().getDefaultOptions().mutations?.retry).toBe(false);
  });
});
