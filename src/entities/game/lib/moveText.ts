/**
 * Moves in plain English, e.g. "Knight g1 to f3", "Queen d1 takes pawn on f7, check".
 *
 * The server sends each move as from/to squares plus chess notation (SAN, e.g. "Qxf7+"). To say
 * which piece moved and what it captured, the game is replayed with chess.js from the start.
 */
import { Chess, type Move, type Square } from 'chess.js';
import { type PlayedMove } from '../model/game.ts';

const PIECE_NAMES: Record<string, string> = {
  p: 'pawn',
  n: 'knight',
  b: 'bishop',
  r: 'rook',
  q: 'queen',
  k: 'king',
};

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/** One move in plain English (from chess.js's full description of it). */
export function describeMove(move: Move): string {
  let text: string;
  if (move.isKingsideCastle()) text = 'Castles kingside (short)';
  else if (move.isQueensideCastle()) text = 'Castles queenside (long)';
  else {
    const piece = cap(PIECE_NAMES[move.piece]);
    text = move.captured
      ? `${piece} ${move.from} takes ${PIECE_NAMES[move.captured]} on ${move.to}`
      : `${piece} ${move.from} to ${move.to}`;
    if (move.isEnPassant()) text += ' (en passant)';
    if (move.promotion) text += `, becomes a ${PIECE_NAMES[move.promotion]}`;
  }
  if (move.san.endsWith('#')) text += ', checkmate';
  else if (move.san.endsWith('+')) text += ', check';
  return text;
}

/**
 * A hint in plain English for screen readers (#128): "knight from g1 to f3", "pawn from e7 to
 * e8, becomes a queen". The piece is read from the position; a square chess.js can't read gives
 * just the squares.
 */
export function describeHint(
  fen: string,
  hint: { from: string; to: string; promotion?: string },
): string {
  let piece: string | undefined;
  try {
    piece = PIECE_NAMES[new Chess(fen).get(hint.from as Square)?.type ?? ''];
  } catch {
    piece = undefined;
  }
  const squares = `from ${hint.from} to ${hint.to}`;
  const text = piece ? `${piece} ${squares}` : squares;
  return hint.promotion ? `${text}, becomes a ${PIECE_NAMES[hint.promotion]}` : text;
}

/**
 * Every move of the game in plain English. Falls back to the chess notation if a move can't be
 * replayed (never expected: the moves come from the server, which checked them).
 */
export function describeMoves(moves: PlayedMove[]): string[] {
  const chess = new Chess();
  return moves.map((played) => {
    try {
      const move = chess.move({
        from: played.from,
        to: played.to,
        ...(played.promotion && { promotion: played.promotion }),
      });
      return describeMove(move);
    } catch {
      return played.san;
    }
  });
}
