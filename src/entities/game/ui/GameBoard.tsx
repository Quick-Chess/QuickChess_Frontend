/**
 * The chess board: drag a piece, or click it and then click a target square.
 *
 * chess.js is used here ONLY for hints (dots on the squares a piece may go to) and to know when
 * to ask for a promotion piece. The server decides whether a move is legal.
 */
import { Chess, type Square as ChessSquare } from 'chess.js';
import { useMemo, useRef, useState, type CSSProperties } from 'react';
import { Chessboard, type PieceDropHandlerArgs, type SquareHandlerArgs } from 'react-chessboard';
import { type Color, type PromotionPiece } from '../model/game.ts';
import { Button } from '../../../shared/ui/index.ts';
import { usePieceLabels } from './pieceLabels.ts';

interface GameBoardProps {
  fen: string;
  orientation: Color;
  /** The side this player moves; null = can't move now (waiting, opponent's turn, game over). */
  canMoveAs: Color | null;
  lastMove?: { from: string; to: string };
  /** A hint (bot games, #128): an arrow and outlined squares, until the caller drops it. */
  hint?: { from: string; to: string };
  onMove(from: string, to: string, promotion?: PromotionPiece): void;
}

interface LegalTarget {
  to: string;
  isPromotion: boolean;
  isCapture: boolean;
}

const HIGHLIGHT_LAST_MOVE: CSSProperties = { backgroundColor: 'rgba(245, 158, 11, 0.35)' };
const HIGHLIGHT_SELECTED: CSSProperties = { backgroundColor: 'rgba(245, 158, 11, 0.6)' };
const DOT: CSSProperties = {
  background: 'radial-gradient(circle, rgba(0,0,0,0.3) 22%, transparent 24%)',
};
const RING: CSSProperties = {
  background: 'radial-gradient(circle, transparent 58%, rgba(0,0,0,0.3) 60%)',
};

/**
 * The hint (#128): blue, against the amber last move, so the two stay apart for colour-blind
 * players (blue and amber differ in every common kind of colour blindness), and an outline rather
 * than a fill, so they differ in shape too. The board's colours are the same in both themes.
 */
const HINT_COLOR = 'rgba(37, 99, 235, 0.85)';
const HINT_SQUARE: CSSProperties = { boxShadow: 'inset 0 0 0 4px rgba(37, 99, 235, 0.9)' };

/** Red glow under a king in check (also stays on after checkmate). */
const CHECK_GLOW: CSSProperties = {
  background:
    'radial-gradient(circle, rgba(220,38,38,0.95) 0%, rgba(220,38,38,0.55) 45%, transparent 75%)',
};

/** The square of the side-to-move's king if it is in check, else null. */
function kingInCheck(chess: Chess): string | null {
  if (!chess.inCheck()) return null;
  const turn = chess.turn();
  for (const row of chess.board()) {
    for (const piece of row) {
      if (piece?.type === 'k' && piece.color === turn) return piece.square;
    }
  }
  return null;
}

export function GameBoard({ fen, orientation, canMoveAs, lastMove, hint, onMove }: GameBoardProps) {
  const [selected, setSelected] = useState<string | null>(null);
  const [promotion, setPromotion] = useState<{ from: string; to: string } | null>(null);

  const chess = useMemo(() => {
    try {
      return new Chess(fen);
    } catch {
      return null; // never expected: the FEN comes from the server
    }
  }, [fen]);

  function targetsFrom(square: string): LegalTarget[] {
    if (!chess || !canMoveAs) return [];
    const piece = chess.get(square as ChessSquare);
    if (!piece || piece.color !== canMoveAs[0]) return [];
    const targets = new Map<string, LegalTarget>();
    for (const move of chess.moves({ square: square as ChessSquare, verbose: true })) {
      targets.set(move.to, {
        to: move.to,
        isPromotion: Boolean(move.promotion),
        isCapture: Boolean(move.captured),
      });
    }
    return [...targets.values()];
  }

  // The selection belongs to one position: a new FEN (any move) clears it.
  const [selectedFen, setSelectedFen] = useState(fen);
  if (selectedFen !== fen) {
    setSelectedFen(fen);
    setSelected(null);
    setPromotion(null);
  }

  const selectedTargets = selected ? targetsFrom(selected) : [];

  /** Returns true if a move was sent (or the promotion chooser opened). */
  function tryMove(from: string, to: string): boolean {
    const target = targetsFrom(from).find((t) => t.to === to);
    if (!target) return false;
    setSelected(null);
    if (target.isPromotion) {
      setPromotion({ from, to });
      return false; // the piece goes back until a promotion piece is chosen
    }
    onMove(from, to);
    return true;
  }

  function onSquareClick({ square }: SquareHandlerArgs) {
    if (promotion) return;
    // A selected piece + a square it can go to = a move (or the promotion chooser).
    if (selected && selectedTargets.some((t) => t.to === square)) {
      tryMove(selected, square);
      return;
    }
    // Otherwise: select this piece (if it can move), or clear the selection.
    setSelected(targetsFrom(square).length > 0 ? square : null);
  }

  function onPieceDrop({ sourceSquare, targetSquare }: PieceDropHandlerArgs): boolean {
    if (!targetSquare || sourceSquare === targetSquare) return false;
    return tryMove(sourceSquare, targetSquare);
  }

  const squareStyles: Record<string, CSSProperties> = {};
  if (lastMove) {
    squareStyles[lastMove.from] = HIGHLIGHT_LAST_MOVE;
    squareStyles[lastMove.to] = HIGHLIGHT_LAST_MOVE;
  }
  const checked = chess ? kingInCheck(chess) : null;
  if (checked) squareStyles[checked] = { ...squareStyles[checked], ...CHECK_GLOW };
  if (hint) {
    squareStyles[hint.from] = { ...squareStyles[hint.from], ...HINT_SQUARE };
    squareStyles[hint.to] = { ...squareStyles[hint.to], ...HINT_SQUARE };
  }
  if (selected) squareStyles[selected] = HIGHLIGHT_SELECTED;
  for (const target of selectedTargets) {
    squareStyles[target.to] = { ...squareStyles[target.to], ...(target.isCapture ? RING : DOT) };
  }

  // Screen readers: name every piece ("White pawn on e2"); the library leaves them unnamed (#114).
  const boardRef = useRef<HTMLDivElement>(null);
  usePieceLabels(boardRef);

  // A square box reserved before the board draws (no layout shift); board-surface: no scroll,
  // zoom or text selection while touching it (index.css, #67).
  return (
    <div
      ref={boardRef}
      className="board-surface relative aspect-square w-full"
      data-testid="board"
      data-hint={hint ? `${hint.from}-${hint.to}` : undefined}
    >
      <Chessboard
        options={{
          id: 'game-board',
          position: fen,
          boardOrientation: orientation,
          squareStyles,
          arrows: hint ? [{ startSquare: hint.from, endSquare: hint.to, color: HINT_COLOR }] : [],
          allowDragging: canMoveAs !== null && promotion === null,
          canDragPiece: ({ piece }) =>
            canMoveAs !== null && piece.pieceType[0] === canMoveAs[0] && promotion === null,
          onPieceDrop,
          onSquareClick,
          onPieceDrag: ({ square }) => setSelected(square),
          darkSquareStyle: { backgroundColor: '#b58863' },
          lightSquareStyle: { backgroundColor: '#f0d9b5' },
          animationDurationInMs: 150,
        }}
      />

      {promotion && canMoveAs && (
        <PromotionChooser
          color={canMoveAs}
          onChoose={(piece) => {
            onMove(promotion.from, promotion.to, piece);
            setPromotion(null);
          }}
          onCancel={() => setPromotion(null)}
        />
      )}
    </div>
  );
}

const PROMOTION_PIECES: { piece: PromotionPiece; white: string; black: string; name: string }[] = [
  { piece: 'q', white: '♕', black: '♛', name: 'Queen' },
  { piece: 'r', white: '♖', black: '♜', name: 'Rook' },
  { piece: 'b', white: '♗', black: '♝', name: 'Bishop' },
  { piece: 'n', white: '♘', black: '♞', name: 'Knight' },
];

function PromotionChooser({
  color,
  onChoose,
  onCancel,
}: {
  color: Color;
  onChoose(piece: PromotionPiece): void;
  onCancel(): void;
}) {
  return (
    <div className="absolute inset-0 z-10 flex items-center justify-center bg-black/50">
      <div className="space-y-3 rounded-xl bg-stone-800 p-4 text-center shadow-xl">
        <p className="font-semibold">Promote to</p>
        <div className="flex gap-2">
          {PROMOTION_PIECES.map((p) => (
            <button
              key={p.piece}
              type="button"
              title={p.name}
              onClick={() => onChoose(p.piece)}
              aria-label={p.name}
              className="h-16 w-16 rounded-md bg-stone-200 text-5xl leading-none text-stone-900 hover:bg-amber-300 sm:h-20 sm:w-20"
            >
              {color === 'white' ? p.white : p.black}
            </button>
          ))}
        </div>
        <Button variant="link" onClick={onCancel} className="text-ink-subtle hover:text-ink">
          Cancel
        </Button>
      </div>
    </div>
  );
}
