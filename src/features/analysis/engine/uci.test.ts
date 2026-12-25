/**
 * Reading Stockfish's answers (#129). The lines are real output of the shipped engine
 * (stockfish-19-lite-single), captured over UCI.
 */
import { describe, expect, it } from 'vitest';
import { InvalidFenError } from './types.ts';
import { checkFen, parseBestMove, parseInfoLine, sideToMove } from './uci.ts';

const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';

describe('parseInfoLine', () => {
  it('a line with White to move: depth, line number, centipawns and the moves', () => {
    const line =
      'info depth 10 seldepth 17 multipv 2 score cp 21 nodes 28310 nps 505535 hashfull 5 time 56 pv d2d4 e5d4 f3d4';

    expect(parseInfoLine(line, 'w')).toEqual({
      multiPv: 2,
      depth: 10,
      evalCp: 21,
      pv: ['d2d4', 'e5d4', 'f3d4'],
    });
  });

  it("Black to move: the engine's score is turned to White's side", () => {
    const line =
      'info depth 10 seldepth 12 multipv 1 score cp -475 nodes 6628 nps 946857 hashfull 0 time 7 pv e8d7 e1d2 d7c7';

    expect(parseInfoLine(line, 'b')?.evalCp).toBe(475);
  });

  it('mate scores, from White’s side too', () => {
    const line = 'info depth 20 multipv 1 score mate 3 nodes 10 pv a1a8 e8d7';

    expect(parseInfoLine(line, 'w')).toMatchObject({ mate: 3 });
    expect(parseInfoLine(line, 'b')).toMatchObject({ mate: -3 });
    expect(parseInfoLine(line, 'w')).not.toHaveProperty('evalCp');
  });

  it('a level position with Black to move is 0, not -0', () => {
    expect(Object.is(parseInfoLine('info depth 5 score cp 0 pv e7e5', 'b')?.evalCp, 0)).toBe(true);
  });

  it('without "multipv": line 1', () => {
    expect(parseInfoLine('info depth 3 score cp 30 pv e2e4', 'w')?.multiPv).toBe(1);
  });

  it.each([
    ['info string Network replica 1: Local memory.'],
    ['info depth 12 currmove e2e4 currmovenumber 1'],
    ['info depth 12 score cp 40 lowerbound nodes 900 pv e2e4'],
    ['info depth 12 score cp 40 upperbound nodes 900 pv e2e4'],
    ['info depth 0 score mate 0'],
    ['info depth 4 score cp 12'],
    ['bestmove e2e4 ponder e7e5'],
    ['id name Stockfish 19 Lite WASM'],
    ['info depth x score cp 1 pv e2e4'],
  ])('not an evaluation: %s', (line) => {
    expect(parseInfoLine(line, 'w')).toBeNull();
  });
});

describe('parseBestMove', () => {
  it('the move, without the ponder move', () => {
    expect(parseBestMove('bestmove b1c3 ponder g8f6')).toBe('b1c3');
  });

  it('a finished position: undefined ("(none)")', () => {
    expect(parseBestMove('bestmove (none)')).toBeUndefined();
  });

  it('any other line: null', () => {
    expect(parseBestMove('info depth 1 score cp 1 pv e2e4')).toBeNull();
  });
});

describe('checkFen', () => {
  it('a position chess.js accepts passes (trimmed)', () => {
    expect(checkFen(`  ${START} `)).toBe(START);
  });

  it.each([
    ['not a FEN', 'hello'],
    ['a second UCI command after a line break', `${START}\ngo infinite`],
    ['a carriage return', `${START}\rquit`],
    ['no kings', '8/8/8/8/8/8/8/8 w - - 0 1'],
    ['the side to move missing', 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR'],
  ])('refused: %s', (_why, fen) => {
    expect(() => checkFen(fen)).toThrow(InvalidFenError);
  });
});

describe('sideToMove', () => {
  it('reads the second field', () => {
    expect(sideToMove(START)).toBe('w');
    expect(sideToMove('4k3/8/8/8/8/8/8/R3K3 b - - 0 1')).toBe('b');
  });
});
