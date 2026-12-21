import { render, waitFor } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { GameBoard } from './GameBoard.tsx';
import { labelPieces, pieceLabel } from './pieceLabels.ts';

const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';

describe('pieceLabel', () => {
  it('names the piece and its square', () => {
    expect(pieceLabel('wP', 'e2')).toBe('White pawn on e2');
    expect(pieceLabel('bQ', 'h4')).toBe('Black queen on h4');
    expect(pieceLabel('wN', 'g1')).toBe('White knight on g1');
  });

  it('gives nothing for anything that is not a piece on a square', () => {
    expect(pieceLabel(null, 'e2')).toBeUndefined();
    expect(pieceLabel('wX', 'e2')).toBeUndefined();
    expect(pieceLabel('wP', 'z9')).toBeUndefined();
    expect(pieceLabel('wP', null)).toBeUndefined();
  });
});

describe('labelPieces', () => {
  it('labels each drag handle from its square and piece', () => {
    document.body.innerHTML = `
      <div data-square="e2"><div aria-roledescription="draggable" role="button"><div data-piece="wP"></div></div></div>
      <div data-square="d8"><div aria-roledescription="draggable" role="button"><div data-piece="bQ"></div></div></div>
      <div data-square="e4"></div>`;
    labelPieces(document.body);
    const handles = document.querySelectorAll('[aria-roledescription="draggable"]');
    expect([...handles].map((h) => h.getAttribute('aria-label'))).toEqual([
      'White pawn on e2',
      'Black queen on d8',
    ]);
  });
});

describe('GameBoard', () => {
  it('names every piece for screen readers (no unnamed buttons)', async () => {
    const { container } = render(
      <GameBoard
        fen={START}
        orientation="white"
        canMoveAs="white"

        onMove={() => {}}
      />,
    );
    await waitFor(() => {
      const handles = container.querySelectorAll('[aria-roledescription="draggable"]');
      expect(handles).toHaveLength(32);
      for (const handle of handles) expect(handle).toHaveAttribute('aria-label');
    });
    expect(container.querySelector('[data-square="e2"] [aria-label]')).toHaveAttribute(
      'aria-label',
      'White pawn on e2',
    );
  });
});
