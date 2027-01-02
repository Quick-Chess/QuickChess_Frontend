/**
 * Texts for the Insights page (#101). The number, time and change formats are shared with the
 * admin area (#153): shared/charts/format.ts, re-exported here.
 */
import { changeAgainst, type Change } from '../../shared/charts/format.ts';

export {
  formatAgo,
  formatCount,
  formatDuration,
  formatMs,
  formatPercent,
  formatStep,
  plural,
  type Change,
} from '../../shared/charts/format.ts';

export const RANGE_NAMES = { '24h': '24 h', '7d': '7 days', '30d': '30 days' } as const;

/** Current against the previous period of the same length. */
export function change(current: number, previous: number, range: keyof typeof RANGE_NAMES): Change {
  return changeAgainst(current, previous, RANGE_NAMES[range]);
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
