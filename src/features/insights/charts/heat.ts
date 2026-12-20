/** The busiest-hours grid (#101), from the backend's hourly counts, on this device's clock. */
export const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'] as const;

/** grid[day][hour], day 0 = Monday, in this device's time zone. */
export function heatGrid(gamesByHour: { from: string; counts: number[] }): number[][] {
  const grid = WEEKDAYS.map(() => Array<number>(24).fill(0));
  const start = Date.parse(gamesByHour.from);
  gamesByHour.counts.forEach((count, i) => {
    if (count === 0) return;
    const at = new Date(start + i * 3_600_000);
    grid[(at.getDay() + 6) % 7]![at.getHours()]! += count;
  });
  return grid;
}

export const hourName = (hour: number) => `${String(hour).padStart(2, '0')}:00`;

/** The busiest weekday-hours, for the summary line and the table. */
export function busiestHours(grid: number[][], limit = 5) {
  return grid
    .flatMap((row, day) => row.map((value, hour) => ({ day, hour, value })))
    .filter((cell) => cell.value > 0)
    .sort((a, b) => b.value - a.value)
    .slice(0, limit)
    .map((cell) => ({ ...cell, label: `${WEEKDAYS[cell.day]} ${hourName(cell.hour)}` }));
}
