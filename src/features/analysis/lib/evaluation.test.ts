/** The formulas of the analysis (#130): win chance, move accuracy, finished positions, texts. */
import { describe, expect, it } from 'vitest';
import {
  describeEval,
  finishedPositionEval,
  formatEval,
  fromEngine,
  moveAccuracy,
  moverChance,
  winChance,
} from './evaluation.ts';

const at = (cp: number) => ({ cp, depth: 10, pv: [], top: [] });

describe('winChance (White, 0–100)', () => {
  it.each([
    [0, 50],
    [100, 59.1],
    [-100, 40.9],
    [300, 75.1],
    [1_000, 97.5],
  ])('%i centipawns → %f %%', (cp, expected) => {
    expect(winChance(at(cp))).toBeCloseTo(expected, 1);
  });

  it('clamped at ±10 pawns: a bigger lead counts as the same', () => {
    expect(winChance(at(5_000))).toBe(winChance(at(1_000)));
    expect(winChance(at(-5_000))).toBe(winChance(at(-1_000)));
  });

  it('mates: 100 for White, 0 for Black; mate on the board by its winner', () => {
    expect(winChance({ mate: 3 })).toBe(100);
    expect(winChance({ mate: -1 })).toBe(0);
    expect(winChance({ mate: 0, winner: 'white' })).toBe(100);
    expect(winChance({ mate: 0, winner: 'black' })).toBe(0);
  });

  it("the mover's chance: Black's is the rest", () => {
    expect(moverChance(at(100), 'black')).toBeCloseTo(40.9, 1);
  });
});

describe('moveAccuracy', () => {
  it.each([
    [0, 100],
    [5, 79.8],
    [10, 63.6],
    [20, 40.0],
    [60, 4.4],
  ])('%i points lost → %f %%', (loss, expected) => {
    expect(moveAccuracy(loss)).toBeCloseTo(expected, 0);
  });

  it('kept between 0 and 100', () => {
    expect(moveAccuracy(100)).toBe(0);
    expect(moveAccuracy(-5)).toBeCloseTo(100, 3);
  });
});

describe('fromEngine', () => {
  it("the best line's score, best move, line and every line's first move", () => {
    expect(
      fromEngine({
        fen: 'x',
        depth: 14,
        bestMove: 'e2e4',
        lines: [
          { multiPv: 1, depth: 14, evalCp: 30, pv: ['e2e4', 'e7e5'] },
          { multiPv: 2, depth: 14, evalCp: 20, pv: ['d2d4'] },
        ],
      }),
    ).toEqual({ cp: 30, depth: 14, best: 'e2e4', pv: ['e2e4', 'e7e5'], top: ['e2e4', 'd2d4'] });
  });

  it('a mate score', () => {
    expect(
      fromEngine({
        fen: 'x',
        depth: 20,
        lines: [{ multiPv: 1, depth: 20, mate: -2, pv: ['d8h4'] }],
      }),
    ).toMatchObject({ mate: -2 });
  });
});

describe('finishedPositionEval', () => {
  it('checkmate: mate on the board, for the side that gave it', () => {
    const foolsMate = 'rnb1kbnr/pppp1ppp/8/4p3/6Pq/5P2/PPPPP2P/RNBQKBNR w KQkq - 1 3';
    expect(finishedPositionEval(foolsMate)).toMatchObject({ mate: 0, winner: 'black' });
  });

  it('stalemate and too little material: level', () => {
    expect(finishedPositionEval('7k/5Q2/6K1/8/8/8/8/8 b - - 0 1')).toMatchObject({ cp: 0 });
    expect(finishedPositionEval('8/8/4k3/8/8/4K3/8/8 w - - 0 1')).toMatchObject({ cp: 0 });
  });

  it('a game that goes on: undefined (the engine decides)', () => {
    expect(
      finishedPositionEval('rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1'),
    ).toBeUndefined();
  });
});

describe('formatEval and describeEval', () => {
  it.each([
    [at(123), '+1.2', 'White is better by 1.2 pawns'],
    [at(-40), '−0.4', 'Black is better by 0.4 pawns'],
    [at(3), '0.0', 'Level'],
    [{ mate: 3, depth: 1, pv: [], top: [] }, 'M3', 'White mates in 3'],
    [{ mate: -2, depth: 1, pv: [], top: [] }, '−M2', 'Black mates in 2'],
    [
      { mate: 0, winner: 'black' as const, depth: 0, pv: [], top: [] },
      '0–1',
      'Checkmate: Black won',
    ],
  ])('%o → %s', (evaluation, short, words) => {
    expect(formatEval(evaluation)).toBe(short);
    expect(describeEval(evaluation)).toBe(words);
  });
});
