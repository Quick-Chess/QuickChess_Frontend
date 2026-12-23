/**
 * Names for the pieces on the board, for screen readers (GitHub issue #114).
 *
 * react-chessboard wraps every piece in a drag handle with role="button" (from its drag-and-drop
 * library) and offers no way to name it, so screen readers heard 32 unnamed buttons. Until the
 * library allows it, the board labels them after each render: "White pawn on e2". The library
 * already marks the square (data-square) and the piece (data-piece: "wP", "bQ", …).
 */
import { useEffect, type RefObject } from 'react';

const COLORS: Record<string, string> = { w: 'White', b: 'Black' };
const PIECES: Record<string, string> = {
  P: 'pawn',
  N: 'knight',
  B: 'bishop',
  R: 'rook',
  Q: 'queen',
  K: 'king',
};

/** "wP", "e2" → "White pawn on e2"; undefined for anything else. */
export function pieceLabel(piece: string | null, square: string | null): string | undefined {
  const color = COLORS[piece?.[0] ?? ''];
  const name = PIECES[piece?.[1] ?? ''];
  if (!color || !name || !square || !/^[a-h][1-8]$/.test(square)) return undefined;
  return `${color} ${name} on ${square}`;
}

/** Names every piece's drag handle inside the board; again whenever the board changes. */
export function labelPieces(board: ParentNode): void {
  for (const handle of board.querySelectorAll<HTMLElement>('[aria-roledescription="draggable"]')) {
    const piece = handle.querySelector('[data-piece]')?.getAttribute('data-piece') ?? null;
    const square = handle.closest('[data-square]')?.getAttribute('data-square') ?? null;
    const label = pieceLabel(piece, square);
    if (label && handle.getAttribute('aria-label') !== label)
      handle.setAttribute('aria-label', label);
  }
}

export function usePieceLabels(board: RefObject<HTMLElement | null>): void {
  useEffect(() => {
    const element = board.current;
    if (!element) return;
    labelPieces(element);
    // Moves, drags and animations replace the piece elements: label the new ones. Only child
    // changes are watched (not attributes), so setting a label doesn't trigger itself.
    const observer = new MutationObserver(() => labelPieces(element));
    observer.observe(element, { childList: true, subtree: true });
    return () => observer.disconnect();
  }, [board]);
}
