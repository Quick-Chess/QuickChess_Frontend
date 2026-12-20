/**
 * The Insights page (GitHub issue #101). Loaded on demand (App.tsx): the charts library stays
 * out of the main bundle.
 */
export const loadInsightsPage = () => import('./InsightsPage.tsx');
