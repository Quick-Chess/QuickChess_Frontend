/**
 * The review (#130) on known evaluation sequences: classification thresholds, Book, Best, mate
 * scores, each side's accuracy and the key moments.
 */
import { describe, expect, it } from 'vitest';
import { positionsOf, type PlayedMove } from '../../../entities/game/index.ts';
import { moveAccuracy, type PositionEval } from './evaluation.ts';
import { classify, keyMoments, lineToSan, reviewMoves, summarise } from './review.ts';

const move = (color: 'white' | 'black', from: string, to: string, san: string): PlayedMove => ({
  color,
  from,
  to,
  san,
  clockMsLeft: 600_000,
});
const cp = (value: number, best?: string, top: string[] = best ? [best] : []): PositionEval => ({
  cp: value,
  depth: 14,
  best,
  pv: best ? [best] : [],
  top,
});

/** 1. f3 e5 2. g4 Qh4#: the fastest checkmate. */
const FOOLS_MATE = [
  move('white', 'f2', 'f3', 'f3'),
  move('black', 'e7', 'e5', 'e5'),
  move('white', 'g2', 'g4', 'g4'),
  move('black', 'd8', 'h4', 'Qh4#'),
];
const FINAL = 'rnb1kbnr/pppp1ppp/8/4p3/6Pq/5P2/PPPPP2P/RNBQKBNR w KQkq - 1 3';
const POSITIONS = positionsOf(FOOLS_MATE, FINAL);
const EVALS: PositionEval[] = [
  cp(20, 'e2e4', ['e2e4', 'd2d4', 'g1f3']),
  cp(-60, 'e7e5', ['e7e5', 'd7d5', 'g8f6']),
  cp(-70, 'b1c3'),
  { mate: -1, depth: 14, best: 'd8h4', pv: ['d8h4'], top: ['d8h4'] },
  { mate: 0, winner: 'black', depth: 0, pv: [], top: [] },
];

describe('classify: the thresholds (points of win chance lost)', () => {
  const by = (loss: number) =>
    classify({ loss, playedBest: false, inTopLines: false, bookPossible: false });

  it.each([
    [0, 'excellent'],
    [1.99, 'excellent'],
    [2, 'good'],
    [4.99, 'good'],
    [5, 'inaccuracy'],
    [9.99, 'inaccuracy'],
    [10, 'mistake'],
    [19.99, 'mistake'],
    [20, 'blunder'],
    [80, 'blunder'],
  ])('%f → %s', (loss, expected) => {
    expect(by(loss)).toBe(expected);
  });

  it("the engine's own move is Best, however the numbers round", () => {
    expect(classify({ loss: 3, playedBest: true, inTopLines: true, bookPossible: false })).toBe(
      'best',
    );
  });

  it('Book: early, one of the top lines, losing under 5 points', () => {
    const book = { playedBest: false, inTopLines: true, bookPossible: true };
    expect(classify({ ...book, loss: 4 })).toBe('book');
    expect(classify({ ...book, loss: 6 })).toBe('inaccuracy');
    expect(classify({ ...book, inTopLines: false, loss: 1 })).toBe('excellent');
  });
});

describe("reviewMoves: Fool's mate", () => {
  const reviews = reviewMoves(FOOLS_MATE, POSITIONS, EVALS);

  it('f3 is not among the top lines: an inaccuracy (about 7 points), and Book stops there', () => {
    expect(reviews[0]).toMatchObject({ classification: 'inaccuracy', bestSan: 'e4' });
    expect(reviews[0]!.loss).toBeCloseTo(7.3, 1);
  });

  it("e5 is the engine's move, but after a non-Book move it's Best, not Book", () => {
    expect(reviews[1]).toMatchObject({ classification: 'best', loss: 0 });
    expect(reviews[1]).not.toHaveProperty('bestSan');
  });

  it("g4 allows mate in one: a blunder, the side's whole remaining chance", () => {
    expect(reviews[2]).toMatchObject({ classification: 'blunder', bestSan: 'Nc3' });
    expect(reviews[2]!.loss).toBeCloseTo(43.6, 1);
  });

  it('the mate itself, worked out on the board: Best, nothing lost', () => {
    expect(reviews[3]).toMatchObject({
      classification: 'best',
      loss: 0,
      accuracy: moveAccuracy(0),
    });
  });

  it("each side's accuracy is the average of its moves; mistakes are counted", () => {
    const white = summarise(reviews, 'white');
    expect(white.accuracy).toBeCloseTo(
      (moveAccuracy(reviews[0]!.loss) + moveAccuracy(reviews[2]!.loss)) / 2,
      5,
    );
    expect(white).toMatchObject({ analysedMoves: 2, inaccuracies: 1, mistakes: 0, blunders: 1 });
    expect(summarise(reviews, 'black').accuracy).toBeCloseTo(100, 2);
  });

  it('key moments: the swings of 10 points or more', () => {
    expect(keyMoments(reviews).map((moment) => moment.ply)).toEqual([3]);
  });
});

describe('reviewMoves: partial results and Book', () => {
  it('a move is reviewed once both its positions are analysed', () => {
    const reviews = reviewMoves(FOOLS_MATE, POSITIONS, [
      EVALS[0],
      EVALS[1],
      undefined,
      undefined,
      undefined,
    ]);
    expect(reviews[0]).toBeDefined();
    expect(reviews.slice(1)).toEqual([undefined, undefined, undefined]);
    expect(summarise(reviews, 'black').accuracy).toBeNull();
  });

  it('opening moves among the top lines are Book, in a row', () => {
    const moves = [move('white', 'e2', 'e4', 'e4'), move('black', 'c7', 'c5', 'c5')];
    const positions = positionsOf(moves, 'unused');
    const evals = [
      cp(20, 'd2d4', ['d2d4', 'e2e4', 'g1f3']),
      cp(30, 'c7c5', ['c7c5', 'e7e5', 'e7e6']),
      cp(30, 'g1f3'),
    ];
    expect(reviewMoves(moves, positions, evals).map((review) => review?.classification)).toEqual([
      'book',
      'book',
    ]);
  });

  it('after move 10 nothing is Book', () => {
    const tenMoves: PlayedMove[] = [
      ['g1', 'f3', 'Nf3'],
      ['g8', 'f6', 'Nf6'],
      ['f3', 'g1', 'Ng1'],
      ['f6', 'g8', 'Ng8'],
      ['g1', 'f3', 'Nf3'],
      ['g8', 'f6', 'Nf6'],
      ['f3', 'g1', 'Ng1'],
      ['f6', 'g8', 'Ng8'],
      ['g1', 'f3', 'Nf3'],
      ['g8', 'f6', 'Nf6'],
      ['f3', 'g1', 'Ng1'],
    ].map(([from, to, san], index) => move(index % 2 === 0 ? 'white' : 'black', from, to, san));
    const positions = positionsOf(tenMoves, 'unused');
    const evals = tenMoves.map((played) =>
      cp(0, 'a2a3', ['a2a3', 'h7h6', `${played.from}${played.to}`]),
    );
    evals.push(cp(0));
    const reviews = reviewMoves(tenMoves, positions, evals);
    expect(reviews[9]?.classification).toBe('book');
    expect(reviews[10]?.classification).toBe('excellent');
  });
});

describe('lineToSan', () => {
  it('UCI moves from a position in SAN, promotions included', () => {
    expect(lineToSan(POSITIONS[0], ['e2e4', 'e7e5', 'g1f3'])).toEqual(['e4', 'e5', 'Nf3']);
    expect(lineToSan('8/P7/8/8/8/8/8/k6K w - - 0 1', ['a7a8q'])).toEqual(['a8=Q+']);
  });

  it('stops at a move that does not fit, and at the limit', () => {
    expect(lineToSan(POSITIONS[0], ['e2e4', 'e2e4'])).toEqual(['e4']);
    expect(lineToSan(POSITIONS[0], ['e2e4', 'e7e5', 'g1f3'], 2)).toHaveLength(2);
  });
});
