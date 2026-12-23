/**
 * The board (#117): selecting and moving by click or tap, legal-move hints, promotion, the check
 * glow, the last move, and positions that change under a selection.
 */
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { GameBoard } from './GameBoard.tsx';

const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
/** White pawn on a7 can promote; Black king h8, White king h1. */
const PROMOTE = '7k/P7/8/8/8/8/8/7K w - - 0 1';
/** The white king on e1 is in check from the black rook on e8. */
const IN_CHECK = '4r2k/8/8/8/8/8/8/4K3 w - - 0 1';
/** White pawn e4 can capture on d5. */
const CAPTURE = 'rnbqkbnr/ppp1pppp/8/3p4/4P3/8/PPPP1PPP/RNBQKBNR w KQkq d6 0 2';

function board(props: Partial<Parameters<typeof GameBoard>[0]> = {}) {
  const onMove = vi.fn();
  const view = render(
    <GameBoard fen={START} orientation="white" canMoveAs="white" onMove={onMove} {...props} />,
  );
  const square = (name: string) =>
    view.container.querySelector<HTMLElement>(`[data-square="${name}"]`)!;
  const click = (name: string) => fireEvent.click(square(name));
  return { ...view, onMove, square, click };
}

/** The square's overlay style: react-chessboard puts square styles on its inner layer. */
const styleOf = (square: HTMLElement) =>
  square.querySelector(':scope > div')?.getAttribute('style') ?? '';

describe('moving by click', () => {
  it('select a piece, see its moves, click a target: the move is sent', () => {
    const b = board();
    b.click('e2');
    expect(styleOf(b.square('e4'))).toContain('radial-gradient'); // a hint dot
    expect(styleOf(b.square('e3'))).toContain('radial-gradient');
    b.click('e4');
    expect(b.onMove).toHaveBeenCalledWith('e2', 'e4');
  });

  it('clicking a square the piece can’t reach clears the selection, without a move', () => {
    const b = board();
    b.click('e2');
    b.click('e5');
    expect(b.onMove).not.toHaveBeenCalled();
    expect(styleOf(b.square('e4'))).not.toContain('radial-gradient');
  });

  it('another of your pieces switches the selection to it', () => {
    const b = board();
    b.click('e2');
    b.click('g1');
    expect(styleOf(b.square('f3'))).toContain('radial-gradient');
    b.click('f3');
    expect(b.onMove).toHaveBeenCalledWith('g1', 'f3');
  });

  it('the opponent’s pieces, empty squares and the opponent’s turn select nothing', () => {
    const b = board();
    b.click('e7');
    b.click('e5');
    expect(b.container.innerHTML).not.toContain('radial-gradient(circle, rgba(0, 0, 0');
    const waiting = board({ canMoveAs: null });
    waiting.click('e2');
    waiting.click('e4');
    expect(waiting.onMove).not.toHaveBeenCalled();
  });

  it('a capture is shown as a ring around the target', () => {
    const b = board({ fen: CAPTURE });
    b.click('e4');
    const ring = styleOf(b.square('d5'));
    const dot = styleOf(b.square('e5'));
    expect(ring).not.toBe(dot);
    b.click('d5');
    expect(b.onMove).toHaveBeenCalledWith('e4', 'd5');
  });
});

describe('promotion', () => {
  it('moving a pawn to the last rank asks which piece; the choice is sent', () => {
    const b = board({ fen: PROMOTE });
    b.click('a7');
    b.click('a8');
    expect(b.onMove).not.toHaveBeenCalled();
    expect(screen.getByText('Promote to')).toBeInTheDocument();
    for (const name of ['Queen', 'Rook', 'Bishop', 'Knight']) {
      expect(screen.getByRole('button', { name })).toHaveTextContent(/[♕♖♗♘]/);
    }
    fireEvent.click(screen.getByRole('button', { name: 'Knight' }));
    expect(b.onMove).toHaveBeenCalledWith('a7', 'a8', 'n');
    expect(screen.queryByText('Promote to')).not.toBeInTheDocument();
  });

  it('Black promotes with black pieces; Cancel keeps the pawn where it was', () => {
    const b = board({
      fen: '7k/8/8/8/8/8/p7/7K b - - 0 1',
      canMoveAs: 'black',
      orientation: 'black',
    });
    b.click('a2');
    b.click('a1');
    expect(screen.getByRole('button', { name: 'Queen' })).toHaveTextContent('♛');
    // While choosing, the board ignores clicks.
    b.click('h8');
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(b.onMove).not.toHaveBeenCalled();
    expect(screen.queryByText('Promote to')).not.toBeInTheDocument();
  });

  it('a new position (the opponent moved) closes the chooser and the selection', () => {
    const b = board({ fen: PROMOTE });
    b.click('a7');
    b.click('a8');
    b.rerender(
      <GameBoard
        fen="7k/P7/8/8/8/8/8/6K1 w - - 0 1"
        orientation="white"
        canMoveAs="white"
        onMove={b.onMove}
      />,
    );
    expect(screen.queryByText('Promote to')).not.toBeInTheDocument();
  });
});

describe('what the board shows', () => {
  it('the king in check glows red', () => {
    const b = board({ fen: IN_CHECK });
    expect(styleOf(b.square('e1'))).toMatch(/220, ?38, ?38/);
  });

  it('the last move is highlighted on both squares', () => {
    const b = board({ lastMove: { from: 'e2', to: 'e4' } });
    expect(styleOf(b.square('e2'))).toBe(styleOf(b.square('e4')));
    expect(styleOf(b.square('e2'))).not.toBe(styleOf(b.square('d2')));
  });
});
