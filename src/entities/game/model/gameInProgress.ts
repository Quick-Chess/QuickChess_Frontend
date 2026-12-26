/**
 * A refused create, join or bot game start because you already have a game (409
 * GAME_IN_PROGRESS, backend #175: one game per player, waiting or being played), and which
 * game that is, so the page can lead you to it.
 */
import { z } from 'zod';
import { ApiError } from '../../../shared/api/ApiError.ts';

const detailsSchema = z.object({
  gameId: z.string(),
  status: z.enum(['waiting', 'active']),
});
export type GameInProgress = z.infer<typeof detailsSchema>;

/** Your game from a 409 GAME_IN_PROGRESS; undefined for any other error, or details that don't match. */
export function gameInProgress(error: unknown): GameInProgress | undefined {
  if (!(error instanceof ApiError) || error.code !== 'GAME_IN_PROGRESS') return undefined;
  const details = detailsSchema.safeParse(error.details);
  return details.success ? details.data : undefined;
}
