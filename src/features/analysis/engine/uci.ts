/**
 * Reading the engine's answers (UCI protocol: one line of text per message) and checking what we
 * send it. Pure functions, so they're tested without a worker.
 */
import { validateFen } from 'chess.js';
import { InvalidFenError, type AnalysisLine } from './types.ts';

/**
 * Only a FEN chess.js accepts reaches the engine (the same rule as the server's): a FEN is one
 * line of six fields, and anything else could carry a second UCI command after a line break.
 */
export function checkFen(fen: string): string {
  const trimmed = fen.trim();
  if (/[\r\n]/.test(trimmed) || !validateFen(trimmed).ok) {
    throw new InvalidFenError('Not a chess position this app can analyse');
  }
  return trimmed;
}

/** 'w' or 'b': who is to move in a FEN that `checkFen` accepted. */
export function sideToMove(fen: string): 'w' | 'b' {
  return fen.split(' ')[1] === 'b' ? 'b' : 'w';
}

/**
 * One `info … score … pv …` line as an `AnalysisLine` (evaluation from White's side), or null
 * for every other line: `info string`, `info currmove`, and bound scores ("lowerbound",
 * "upperbound": a search window's guess, not an evaluation).
 */
export function parseInfoLine(line: string, turn: 'w' | 'b'): AnalysisLine | null {
  const words = line.trim().split(/\s+/);
  if (words[0] !== 'info' || words[1] === 'string') return null;

  let depth: number | undefined;
  let multiPv = 1;
  let cp: number | undefined;
  let mate: number | undefined;
  let pv: string[] | undefined;
  for (let i = 1; i < words.length; i++) {
    const word = words[i];
    if (word === 'depth') depth = Number(words[++i]);
    else if (word === 'multipv') multiPv = Number(words[++i]);
    else if (word === 'lowerbound' || word === 'upperbound') return null;
    else if (word === 'score') {
      const kind = words[++i];
      const value = Number(words[++i]);
      if (kind === 'cp') cp = value;
      else if (kind === 'mate') mate = value;
    } else if (word === 'pv') {
      pv = words.slice(i + 1);
      break;
    }
  }

  if (depth === undefined || !Number.isInteger(depth) || !pv?.length) return null;
  if (!Number.isInteger(multiPv) || multiPv < 1) return null;
  const sign = turn === 'w' ? 1 : -1;
  if (mate !== undefined && Number.isFinite(mate)) {
    return { multiPv, depth, mate: sign * mate, pv };
  }
  if (cp !== undefined && Number.isFinite(cp)) {
    // `|| 0` keeps "-0" (Black to move, level) out of the results.
    return { multiPv, depth, evalCp: sign * cp || 0, pv };
  }
  return null;
}

/** The move of a `bestmove` line ("bestmove e2e4 ponder e7e5"), undefined for "(none)"; null if it isn't one. */
export function parseBestMove(line: string): string | undefined | null {
  const words = line.trim().split(/\s+/);
  if (words[0] !== 'bestmove') return null;
  const move = words[1];
  return move && move !== '(none)' ? move : undefined;
}
