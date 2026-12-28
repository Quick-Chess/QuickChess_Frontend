/**
 * The Spectate list's data (#203): GET /games/spectate, asked again every SPECTATE_REFRESH_MS
 * while the page is visible (TanStack Query pauses the interval in a hidden tab) and as soon as
 * the tab is shown again. The previous list stays on screen while the next one loads.
 */
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { gameKeys, gamesApi } from '../../../entities/game/index.ts';

export const SPECTATE_REFRESH_MS = 10_000;

export function useSpectateList(hideWaiting: boolean) {
  const waiting = !hideWaiting;
  return useQuery({
    queryKey: gameKeys.spectate(waiting),
    queryFn: () => gamesApi.spectateList(waiting),
    refetchInterval: SPECTATE_REFRESH_MS,
    refetchIntervalInBackground: false,
    refetchOnWindowFocus: 'always',
    staleTime: 0,
    placeholderData: keepPreviousData,
  });
}
