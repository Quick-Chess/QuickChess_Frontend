/**
 * Hooks for pages that refresh on their own (Insights #101, the admin area #153): the current
 * time for "updated N s ago", and whether the tab is visible (refreshing pauses while it isn't).
 * Moved here from features/insights/useInsights.ts.
 */
import { useEffect, useState } from 'react';

/** The current time, every second (or `everyMs`). */
export function useNow(everyMs = 1000): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), everyMs);
    return () => clearInterval(timer);
  }, [everyMs]);
  return now;
}

/** Whether this tab is visible. */
export function usePageVisible(): boolean {
  const [visible, setVisible] = useState(() => document.visibilityState !== 'hidden');
  useEffect(() => {
    const update = () => setVisible(document.visibilityState !== 'hidden');
    document.addEventListener('visibilitychange', update);
    return () => document.removeEventListener('visibilitychange', update);
  }, []);
  return visible;
}
