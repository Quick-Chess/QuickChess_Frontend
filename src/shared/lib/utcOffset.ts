/**
 * How far this device's clock is ahead of UTC, in whole quarters of an hour (India: 330), for
 * the charts whose days and hours start at the viewer's midnight (Insights #101, the admin area
 * #153). Moved here from features/insights/insightsApi.ts.
 */
export function viewerUtcOffset(date: Pick<Date, 'getTimezoneOffset'> = new Date()): number {
  const minutes = -date.getTimezoneOffset();
  // "+ 0" turns UTC's -0 into 0.
  return Math.max(-720, Math.min(840, Math.round(minutes / 15) * 15)) + 0;
}
