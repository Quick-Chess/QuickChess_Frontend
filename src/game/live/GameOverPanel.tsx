import type { ReactNode } from 'react';
import { Link } from 'react-router';
import { resultHeadline, resultReason } from '../gameText.ts';
import { type Color, type GameResult } from '../../entities/game/index.ts';

/** Shown over the board when the game ends; "View board" closes it to see the final position. */
export function GameOverPanel(props: {
  result: GameResult;
  yourColor: Color;
  onClose(): void;
  /** The rematch controls. */
  children: ReactNode;
}) {
  const { result, yourColor, onClose, children } = props;
  const won = result.winner === yourColor;
  const lost = result.winner !== null && !won;
  return (
    <div
      role="alertdialog"
      aria-label="Game over"
      className="absolute inset-0 z-10 flex items-center justify-center bg-black/55"
    >
      <div className="w-72 space-y-3 rounded-xl bg-stone-800 p-6 text-center shadow-2xl">
        <p
          className={`text-3xl font-bold ${
            won ? 'text-green-400' : lost ? 'text-red-400' : 'text-amber-300'
          }`}
        >
          {resultHeadline(result, yourColor)}
        </p>
        <p className="text-sm text-stone-300">{resultReason(result, yourColor)}</p>
        <div className="flex flex-col items-center gap-2 pt-1">{children}</div>
        <div className="flex justify-center gap-2 pt-1">
          <button
            type="button"
            onClick={onClose}
            className="rounded-md border border-stone-600 px-3 py-2 text-sm hover:bg-stone-700"
          >
            View board
          </button>
          <Link
            to="/lobby"
            className="rounded-md bg-amber-500 px-3 py-2 text-sm font-semibold text-stone-900 hover:bg-amber-400"
          >
            New game
          </Link>
        </div>
      </div>
    </div>
  );
}
