/**
 * The computer opponent's server data, as TanStack Query hooks (GitHub issue #58), for the bot
 * setup and the lobby card.
 *
 * - **The catalogue** (`useBotCatalog`) is kept for 5 minutes, as long as the server lets it be
 *   cached (Cache-Control max-age=300 while bot games are on).
 * - **Your bot game in progress** (`useActiveBotGame`) comes from the lobby's "your current
 *   games" query (same key and settings), so the lobby asks once for both.
 * - **Starting a game** (`useCreateBotGame`) is a mutation: on success the lobby's "your current
 *   games" is out of date, so it is invalidated. Every game is 10+0 for now (botsApi).
 */
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  botKeys,
  botsApi,
  gameKeys,
  gamesApi,
  type BotGameRequest,
  type GameWithColor,
} from '../../../entities/game/index.ts';

export const BOT_CATALOG_STALE_MS = 5 * 60 * 1000;

export function useBotCatalog() {
  return useQuery({
    queryKey: botKeys.catalog(),
    queryFn: () => botsApi.catalog(),
    staleTime: BOT_CATALOG_STALE_MS,
  });
}

export function useCreateBotGame() {
  const queryClient = useQueryClient();
  return useMutation<GameWithColor, unknown, BotGameRequest>({
    mutationFn: (request) => botsApi.createGame(request),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: gameKeys.current() }),
  });
}

/** Your bot game being played now, if any (one at a time, #62): its id for "Continue". */
export function useActiveBotGame(): string | undefined {
  const { data: games } = useQuery({
    queryKey: gameKeys.current(),
    queryFn: () => gamesApi.currentGames(),
    staleTime: 0,
    refetchOnMount: 'always',
  });
  return games?.find((game) => game.bot !== null && game.status === 'active')?.gameId;
}
