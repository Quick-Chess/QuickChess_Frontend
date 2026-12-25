/**
 * Turning a game's position evaluations into a review (GitHub issue #130): each move's
 * classification and accuracy, each player's accuracy and mistakes, and the key moments.
 *
 * A move is judged by the win chance its mover gave away: the chance before it (the engine's
 * best play from there) minus the chance after it, from the mover's side (evaluation.ts).
 *
 * | Classification | When                                                                 |
 * | -------------- | -------------------------------------------------------------------- |
 * | Book           | One of the first 10 moves (5 each), every earlier move Book too, and one of the engine's top 3 moves, losing under 5 points |
 * | Best           | The engine's own first choice                                        |
 * | Excellent      | Loses under 2 points                                                 |
 * | Good           | Under 5                                                              |
 * | Inaccuracy     | Under 10                                                             |
 * | Mistake        | Under 20                                                             |
 * | Blunder        | 20 points or more                                                    |
 *
 * There is no opening database: "Book" only means the move is one the engine itself rates near
 * the top in the opening.
 */
import { Chess } from 'chess.js';
import type { PlayedMove } from '../../../entities/game/index.ts';
import { moveAccuracy, moverChance, type PositionEval, type Side } from './evaluation.ts';

export type Classification =
  'book' | 'best' | 'excellent' | 'good' | 'inaccuracy' | 'mistake' | 'blunder';

/** A move losing less than this many points of win chance is at least this good. */
export const LOSS_LIMITS = { excellent: 2, good: 5, inaccuracy: 10, mistake: 20 } as const;
/** "Book" is possible in the first this-many moves (plies). */
export const BOOK_PLIES = 10;
/** Lines asked of the engine in those positions, so a near-best opening move counts too. */
export const BOOK_LINES = 3;

export interface MoveReview {
  /** 1 = the first move. */
  ply: number;
  move: PlayedMove;
  classification: Classification;
  /** Win chance given away, in points (0–100). */
  loss: number;
  /** 0–100. */
  accuracy: number;
  /** The position before and after it. */
  before: PositionEval;
  after: PositionEval;
  /** The engine's best move instead (SAN), when it wasn't the one played. */
  bestSan?: string;
}

/** The move in UCI notation ("e2e4", "e7e8q"), as the engine writes it. */
export function uciOf(move: PlayedMove): string {
  return `${move.from}${move.to}${move.promotion ?? ''}`;
}

export function classify(input: {
  loss: number;
  playedBest: boolean;
  inTopLines: boolean;
  /** The move could be Book: early enough, and every earlier move was Book. */
  bookPossible: boolean;
}): Classification {
  const { loss, playedBest, inTopLines, bookPossible } = input;
  if (bookPossible && inTopLines && loss < LOSS_LIMITS.good) return 'book';
  if (playedBest) return 'best';
  if (loss < LOSS_LIMITS.excellent) return 'excellent';
  if (loss < LOSS_LIMITS.good) return 'good';
  if (loss < LOSS_LIMITS.inaccuracy) return 'inaccuracy';
  if (loss < LOSS_LIMITS.mistake) return 'mistake';
  return 'blunder';
}

/**
 * One review per move (index 0 = the first move), undefined while either of its positions is
 * still being analysed. `positions[n]` is the FEN after n moves; `evals` lines up with it.
 */
export function reviewMoves(
  moves: PlayedMove[],
  positions: string[],
  evals: (PositionEval | undefined)[],
): (MoveReview | undefined)[] {
  const reviews: (MoveReview | undefined)[] = [];
  let bookSoFar = true;
  moves.forEach((move, index) => {
    const ply = index + 1;
    const before = evals[index];
    const after = evals[ply];
    if (!before || !after) {
      bookSoFar = false; // unknown yet: later moves can't be Book on top of it
      reviews.push(undefined);
      return;
    }
    const mover: Side = move.color;
    const loss = Math.max(0, moverChance(before, mover) - moverChance(after, mover));
    const played = uciOf(move);
    const playedBest = before.best === played;
    const classification = classify({
      loss,
      playedBest,
      inTopLines: before.top.includes(played),
      bookPossible: bookSoFar && ply <= BOOK_PLIES,
    });
    bookSoFar = classification === 'book';
    reviews.push({
      ply,
      move,
      classification,
      loss,
      accuracy: moveAccuracy(loss),
      before,
      after,
      ...(!playedBest && before.best && { bestSan: lineToSan(positions[index], [before.best])[0] }),
    });
  });
  return reviews;
}

export interface PlayerSummary {
  /** The average of the analysed moves' accuracies; null before any is analysed. */
  accuracy: number | null;
  analysedMoves: number;
  inaccuracies: number;
  mistakes: number;
  blunders: number;
}

export function summarise(reviews: (MoveReview | undefined)[], side: Side): PlayerSummary {
  const own = reviews.filter((review): review is MoveReview => review?.move.color === side);
  const count = (classification: Classification) =>
    own.filter((review) => review.classification === classification).length;
  return {
    accuracy:
      own.length > 0 ? own.reduce((sum, review) => sum + review.accuracy, 0) / own.length : null,
    analysedMoves: own.length,
    inaccuracies: count('inaccuracy'),
    mistakes: count('mistake'),
    blunders: count('blunder'),
  };
}

/** The biggest swings: up to `max` mistakes and blunders, largest first chosen, in game order. */
export function keyMoments(reviews: (MoveReview | undefined)[], max = 5): MoveReview[] {
  return reviews
    .filter((review): review is MoveReview => review !== undefined)
    .filter((review) => review.loss >= LOSS_LIMITS.inaccuracy)
    .sort((a, b) => b.loss - a.loss)
    .slice(0, max)
    .sort((a, b) => a.ply - b.ply);
}

/** A line of UCI moves from a position, in SAN ("Nf3", "exd5"); stops at a move that doesn't fit. */
export function lineToSan(fen: string, line: string[], max = 8): string[] {
  let chess: Chess;
  try {
    chess = new Chess(fen);
  } catch {
    return [];
  }
  const sans: string[] = [];
  for (const uci of line.slice(0, max)) {
    try {
      const move = chess.move({
        from: uci.slice(0, 2),
        to: uci.slice(2, 4),
        ...(uci.length > 4 && { promotion: uci[4] }),
      });
      sans.push(move.san);
    } catch {
      break;
    }
  }
  return sans;
}
