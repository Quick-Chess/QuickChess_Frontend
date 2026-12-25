/**
 * A position's evaluation and the formulas built on it (GitHub issue #130). Everything is from
 * **White's** side unless a function says "mover".
 *
 * Win chance (0–100 %), the expected score for White from the engine's centipawns. The logistic
 * curve Lichess publishes for its analysis, fitted on its players' games:
 *
 *   win % = 50 + 50 · (2 / (1 + e^(−0.00368208 · cp)) − 1)        cp clamped to ±1000
 *
 * so +1.00 (a pawn) ≈ 59 %, +3.00 ≈ 75 %, +10.00 ≈ 98 %. A forced mate is 100 % (or 0 %).
 *
 * Move accuracy (0–100 %), from how much win chance the mover gave away (the same source):
 *
 *   accuracy = 103.1668 · e^(−0.04354 · loss) − 3.1669             clamped to 0–100
 *
 * so a move that loses nothing is 100 %, 5 points ≈ 80 %, 10 ≈ 64 %, 20 ≈ 40 %. A player's
 * accuracy is the plain average of their moves' accuracies (`summarise` in review.ts).
 */
import { Chess } from 'chess.js';
import type { AnalysisResult } from '../engine/types.ts';

export type Side = 'white' | 'black';

export interface PositionEval {
  /** Centipawns from White's side (absent with a mate score). */
  cp?: number;
  /** Moves to mate from White's side: > 0 White mates, < 0 Black mates; 0 = mate on the board. */
  mate?: number;
  /** With `mate: 0`: who delivered it. */
  winner?: Side;
  /** The engine's depth (0 for a finished position, worked out without it). */
  depth: number;
  /** The engine's best move here (UCI), and its main line. Absent in a finished position. */
  best?: string;
  pv: string[];
  /** The first move of each of the engine's top lines (for "Book"). */
  top: string[];
}

const CP_LIMIT = 1_000;

/** White's win chance in a position, 0–100. */
export function winChance(evaluation: Pick<PositionEval, 'cp' | 'mate' | 'winner'>): number {
  const { cp, mate, winner } = evaluation;
  if (mate !== undefined) {
    if (mate > 0) return 100;
    if (mate < 0) return 0;
    return winner === 'black' ? 0 : 100;
  }
  const clamped = Math.max(-CP_LIMIT, Math.min(CP_LIMIT, cp ?? 0));
  return 50 + 50 * (2 / (1 + Math.exp(-0.00368208 * clamped)) - 1);
}

/** The mover's win chance (White's, or 100 minus it for Black). */
export function moverChance(evaluation: PositionEval, mover: Side): number {
  const white = winChance(evaluation);
  return mover === 'white' ? white : 100 - white;
}

/** One move's accuracy from the win chance it lost (in points, 0–100). */
export function moveAccuracy(loss: number): number {
  const accuracy =
    103.1668100711649 * Math.exp(-0.04354415386753951 * Math.max(0, loss)) - 3.166924740191411;
  return Math.max(0, Math.min(100, accuracy));
}

/** The engine's answer for a position, as a `PositionEval` (its best line's score). */
export function fromEngine(result: AnalysisResult): PositionEval {
  const best = result.lines[0];
  return {
    ...(best?.mate !== undefined ? { mate: best.mate } : { cp: best?.evalCp ?? 0 }),
    depth: result.depth,
    best: result.bestMove,
    pv: best?.pv ?? [],
    top: result.lines.map((line) => line.pv[0]).filter((move): move is string => Boolean(move)),
  };
}

/**
 * A finished position, worked out without the engine (it answers those with no lines): checkmate
 * → mate on the board, for the side that delivered it; stalemate, too little material or the
 * fifty-move rule → 0.00.
 * Undefined while the game can go on.
 */
export function finishedPositionEval(fen: string): PositionEval | undefined {
  let chess: Chess;
  try {
    chess = new Chess(fen);
  } catch {
    return undefined;
  }
  if (chess.isCheckmate()) {
    return { mate: 0, winner: chess.turn() === 'w' ? 'black' : 'white', depth: 0, pv: [], top: [] };
  }
  if (chess.isStalemate() || chess.isDraw()) {
    return { cp: 0, depth: 0, pv: [], top: [] };
  }
  return undefined;
}

/** "+1.2", "−0.4", "0.0", "M3", "−M3", or "1–0" / "0–1" for mate on the board. */
export function formatEval(evaluation: PositionEval): string {
  const { cp, mate, winner } = evaluation;
  if (mate !== undefined) {
    if (mate === 0) return winner === 'black' ? '0–1' : '1–0';
    return mate > 0 ? `M${mate}` : `−M${-mate}`;
  }
  const pawns = (cp ?? 0) / 100;
  if (Math.abs(pawns) < 0.05) return '0.0';
  return `${pawns > 0 ? '+' : '−'}${Math.abs(pawns).toFixed(1)}`;
}

/** The same in words for screen readers: "White is better by 1.2 pawns", "Black mates in 3". */
export function describeEval(evaluation: PositionEval): string {
  const { cp, mate, winner } = evaluation;
  if (mate !== undefined) {
    if (mate === 0) return `Checkmate: ${winner === 'black' ? 'Black' : 'White'} won`;
    const side = mate > 0 ? 'White' : 'Black';
    return `${side} mates in ${Math.abs(mate)}`;
  }
  const pawns = Math.abs(cp ?? 0) / 100;
  if (pawns < 0.05) return 'Level';
  return `${(cp ?? 0) > 0 ? 'White' : 'Black'} is better by ${pawns.toFixed(1)} pawns`;
}
