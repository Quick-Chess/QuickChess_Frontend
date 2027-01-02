/** The Insights calls (backend #106). Logged-in players; answers checked against model.ts. */
import { apiClient } from '../../shared/api/instance.ts';
import { viewerUtcOffset } from '../../shared/lib/utcOffset.ts';
import {
  summarySchema,
  trendsSchema,
  type InsightsSummary,
  type InsightsTrends,
  type Range,
} from './model.ts';

export { viewerUtcOffset };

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
