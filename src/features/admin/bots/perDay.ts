/**
 * Games per day for the chart (#175): the backend leaves out days without games; the chart
 * shows them as 0. A day starts at the viewer's midnight, on the same fixed offset the request
 * sent (utcOffset, minutes ahead of UTC), so the days match the backend's.
 */
const DAY_SECONDS = 86_400;

/** The day (a whole number) that Unix second `seconds` falls in, on the clock `utcOffset`. */
function dayOf(seconds: number, utcOffset: number): number {
  return Math.floor((seconds + utcOffset * 60) / DAY_SECONDS);
}

/**
 * Every day from `from` to `now`, in order: { t (ms, the day's start), games }. A day the
 * backend sent outside that span is kept (a clock ahead or behind), never dropped.
 */
export function gamesPerDay(
  perDay: readonly { start: number; games: number }[],
  from: string,
  now: number,
  utcOffset: number,
): { t: number; games: number }[] {
  const byDay = new Map<number, number>();
  for (const day of perDay) {
    const key = dayOf(day.start, utcOffset);
    byDay.set(key, (byDay.get(key) ?? 0) + day.games);
  }
  const first = Math.min(dayOf(Date.parse(from) / 1000, utcOffset), ...byDay.keys());
  const last = Math.max(dayOf(now / 1000, utcOffset), ...byDay.keys());
  const days: { t: number; games: number }[] = [];
  for (let day = first; day <= last; day++) {
    days.push({ t: (day * DAY_SECONDS - utcOffset * 60) * 1000, games: byDay.get(day) ?? 0 });
  }
  return days;
}
