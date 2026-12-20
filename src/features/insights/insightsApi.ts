/** The Insights calls (backend #106). Logged-in players; answers checked against model.ts. */
import { apiClient } from '../../shared/api/instance.ts';
import {
  summarySchema,
  trendsSchema,
  type InsightsSummary,
  type InsightsTrends,
  type Range,
} from './model.ts';

/** How far this device's clock is ahead of UTC, in whole quarters of an hour (India: 330). */
export function viewerUtcOffset(date: Pick<Date, 'getTimezoneOffset'> = new Date()): number {
  const minutes = -date.getTimezoneOffset();
  // "+ 0" turns UTC's -0 into 0.
  return Math.max(-720, Math.min(840, Math.round(minutes / 15) * 15)) + 0;
}

export const insightsApi = {
  summary(): Promise<InsightsSummary> {
    return apiClient.get('/insights/summary', { schema: summarySchema });
  },
  trends(range: Range, utcOffset = viewerUtcOffset()): Promise<InsightsTrends> {
    const query = new URLSearchParams({ range, utcOffset: String(utcOffset) });
    return apiClient.get(`/insights/trends?${query.toString()}`, { schema: trendsSchema });
  },
};

export const insightsKeys = {
  summary: ['insights', 'summary'] as const,
  trends: (range: Range) => ['insights', 'trends', range] as const,
};
