/** Number, time and change formatting for the Insights page (#101). */

const compact = new Intl.NumberFormat('en', { notation: 'compact', maximumFractionDigits: 1 });
const whole = new Intl.NumberFormat('en');

/** 1,284 · 12.9K · 4.2M; whole numbers under 10,000 in full. */
export function formatCount(value: number): string {
  if (Math.abs(value) < 10_000) return whole.format(Math.round(value * 10) / 10);
  return compact.format(value);
}

/** "1 player", "3 players". */
export function plural(count: number, one: string, many = `${one}s`): string {
  return `${formatCount(count)} ${count === 1 ? one : many}`;
}

/** 0.0421 → "4.2%"; null → "—". */
export function formatPercent(value: number | null, digits = 1): string {
  if (value === null) return '—';
  const percent = value * 100;
  if (percent > 0 && percent < 0.1) return '<0.1%';
  return `${percent.toFixed(percent >= 10 || Number.isInteger(percent) ? 0 : digits)}%`;
}

/** 12.4 → "12 ms", 1530 → "1.53 s"; null → "—". */
export function formatMs(value: number | null): string {
  if (value === null) return '—';
  if (value >= 1000) return `${(value / 1000).toFixed(2)} s`;
  return `${value < 10 ? value.toFixed(1) : Math.round(value)} ms`;
}

/** Seconds → "3 d 4 h", "5 h 12 m", "42 s". */
export function formatDuration(seconds: number): string {
  const d = Math.floor(seconds / 86_400);
  const h = Math.floor((seconds % 86_400) / 3_600);
  const m = Math.floor((seconds % 3_600) / 60);
  if (d > 0) return `${d} d ${h} h`;
  if (h > 0) return `${h} h ${m} m`;
  if (m > 0) return `${m} m`;
  return `${Math.floor(seconds)} s`;
}

/** How long ago, for "Updated 12 s ago". */
export function formatAgo(ms: number): string {
  const seconds = Math.max(0, Math.round(ms / 1000));
  if (seconds < 5) return 'just now';
  if (seconds < 60) return `${seconds} s ago`;
  const minutes = Math.round(seconds / 60);
  return minutes < 60 ? `${minutes} min ago` : `${Math.round(minutes / 60)} h ago`;
}

export interface Change {
  /** Signed share, e.g. 0.25 for +25%; null when there's nothing to compare with. */
  ratio: number | null;
  direction: 'up' | 'down' | 'flat';
  /** "+25% vs previous 24 h", "New vs previous 7 d", "No change vs …" */
  label: string;
}

export const RANGE_NAMES = { '24h': '24 h', '7d': '7 days', '30d': '30 days' } as const;

/** Current against the previous period of the same length. */
export function change(current: number, previous: number, range: keyof typeof RANGE_NAMES): Change {
  const period = `vs previous ${RANGE_NAMES[range]}`;
  if (previous === 0) {
    return current === 0
      ? { ratio: null, direction: 'flat', label: `No change ${period}` }
      : { ratio: null, direction: 'up', label: `New activity ${period}` };
  }
  const ratio = (current - previous) / previous;
  if (Math.abs(ratio) < 0.005) return { ratio: 0, direction: 'flat', label: `No change ${period}` };
  const sign = ratio > 0 ? '+' : '−';
  return {
    ratio,
    direction: ratio > 0 ? 'up' : 'down',
    label: `${sign}${formatPercent(Math.abs(ratio), 0)} ${period}`,
  };
}

const hourLabel = new Intl.DateTimeFormat(undefined, { hour: '2-digit', minute: '2-digit' });
const dayLabel = new Intl.DateTimeFormat(undefined, { day: 'numeric', month: 'short' });
const dayHourLabel = new Intl.DateTimeFormat(undefined, {
  weekday: 'short',
  hour: '2-digit',
  minute: '2-digit',
});

/** An axis or tooltip label for a time step: hours show the time, days the date. */
export function formatStep(ms: number, stepSeconds: number, withDay = false): string {
  if (stepSeconds >= 86_400) return dayLabel.format(ms);
  return withDay ? dayHourLabel.format(ms) : hourLabel.format(ms);
}

const END_REASON_NAMES: Record<string, string> = {
  checkmate: 'Checkmate',
  resignation: 'Resignation',
  timeout: 'Time ran out',
  no_first_move: 'No first move (cancelled)',
  disconnected: 'Left the game',
  stalemate: 'Stalemate',
  insufficient_material: 'Insufficient material',
  threefold_repetition: 'Threefold repetition',
  fifty_move_rule: 'Fifty-move rule',
  draw_agreed: 'Draw agreed',
  aborted: 'Aborted (no result)',
};

export function endReasonName(reason: string): string {
  return END_REASON_NAMES[reason] ?? reason;
}

export const CLIENT_NAMES = {
  website: 'Website',
  'home-screen': 'Home Screen app',
  android: 'Android app',
} as const;
