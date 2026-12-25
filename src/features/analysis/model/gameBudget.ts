/**
 * How long the engine spends on each position of a game (GitHub issue #130). A whole game is
 * many positions, so each gets less than a single position would (#129's `deviceBudget`): a
 * 60-move game (121 positions) at 0.3 s each takes about 40 s.
 */
import type { DeviceBudget } from '../engine/deviceBudget.ts';

export interface GameBudget {
  name: 'quick' | 'light' | 'deep';
  /** Plies; the search stops at whichever of depth and time comes first. */
  depth: number;
  movetimeMs: number;
}

/** A normal device. */
export const QUICK_BUDGET: GameBudget = { name: 'quick', depth: 14, movetimeMs: 300 };
/** A weak device (#129's rule: few cores or little memory). */
export const LIGHT_BUDGET: GameBudget = { name: 'light', depth: 10, movetimeMs: 150 };
/** "Re-analyse deeper", on any device. */
export const DEEP_BUDGET: GameBudget = { name: 'deep', depth: 18, movetimeMs: 1_000 };

export function gameBudgetFor(device: Pick<DeviceBudget, 'weak'>): GameBudget {
  return device.weak ? LIGHT_BUDGET : QUICK_BUDGET;
}
