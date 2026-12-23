import type { ReactNode } from 'react';
import { Link } from 'react-router';
import {
  type Color,
  type GameResult,
  resultHeadline,
  resultReason,
} from '../../../entities/game/index.ts';
import { Button, buttonClassName } from '../../../shared/ui/index.ts';

/** Shown over the board when the game ends; "View board" closes it to see the final position. */
export function GameOverPanel(props: {
  result: GameResult;
  yourColor: Color;
  onClose(): void;
  /** The rematch controls (a bot game: Play again, the notes). */
  children: ReactNode;
  /** The close button's label: "View board" (default), or "Review" in a bot game. */
  closeLabel?: string;
  /** Next to it: "New game" (the lobby) by default; a bot game puts Change settings there. */
  footer?: ReactNode;
}) {
  const { result, yourColor, onClose, children, closeLabel = 'View board', footer } = props;
  const won = result.winner === yourColor;
  const lost = result.winner !== null && !won;
  return (
    <div
      role="alertdialog"
      aria-label="Game over"
      // Escape (and the Android back button, which sends it) closes it like "View board".
      onKeyDown={(event) => {
        if (event.key === 'Escape') onClose();
      }}
      className="absolute inset-0 z-10 flex items-center justify-center bg-black/55"
    >
      <div className="w-72 space-y-3 rounded-card bg-panel p-card text-center shadow-2xl">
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
          <Button onClick={onClose} className="px-3">
            {closeLabel}
          </Button>
          {footer ?? (
            <Link
              to="/lobby"
              className={buttonClassName({ variant: 'primary', className: 'px-3' })}
            >
              New game
            </Link>
          )}
        </div>
      </div>
    </div>
  );
}
