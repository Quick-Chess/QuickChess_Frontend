/**
 * The Insights data (#101) with TanStack Query: the summary every 15 s and the trends every
 * 60 s, both paused while the tab is hidden (TanStack's default) and refreshed on return.
 * Switching the range keeps the previous chart on screen until the new one arrives.
 */
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { insightsApi, insightsKeys } from './insightsApi.ts';
import type { Range } from './model.ts';

export { useNow, usePageVisible } from '../../shared/lib/liveClock.ts';

export const SUMMARY_EVERY_MS = 15_000;
export const TRENDS_EVERY_MS = 60_000;

export function useInsightsSummary() {
  return useQuery({
    queryKey: insightsKeys.summary,
    queryFn: () => insightsApi.summary(),
    refetchInterval: SUMMARY_EVERY_MS,
    refetchOnWindowFocus: true,
    staleTime: SUMMARY_EVERY_MS,
  });
}

export function useInsightsTrends(range: Range) {
  return useQuery({
    queryKey: insightsKeys.trends(range),
    queryFn: () => insightsApi.trends(range),
    refetchInterval: TRENDS_EVERY_MS,
    refetchOnWindowFocus: true,
    staleTime: TRENDS_EVERY_MS,
    placeholderData: keepPreviousData,
  });
}
