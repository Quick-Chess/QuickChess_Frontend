import type { ReactNode } from 'react';
import { Link } from 'react-router';
import {
  BotAvatar,
  botResultHeadline,
  type BotView,
  type Color,
  type GameResult,
  resultHeadline,
  resultReason,
  SavedVisibility,
  type Visibility,
} from '../../../entities/game/index.ts';
import { CopyLinkButton } from './GameHeaderButtons.tsx';
import { Alert, Button, buttonClassName } from '../../../shared/ui/index.ts';

/**
 * Shown over the board when the game ends.
 *
 * A game between people (Quick-Chess/QuickChess_Backend#177): the result, "View board" (opens the
 * saved game from Past games) and "Back to lobby". The connection has closed; there is no rematch.
 * A bot game: the opponent's face (a nod when it won, a sink when it lost; no motion for reduced
 * motion) and "You beat Vera!" / "Vera wins" (#127); "Review" (the moves on this page), Play
 * again and Change settings.
 *
 * Both say whether the game is public or private (#182; it was chosen at creation and can't be
 * changed), and a public game offers Copy replay link (/games/<id>/replay).
 *
 * Whether the game was saved (`game_saved`, Quick-Chess/QuickChess_Backend#221): "Saved in your
 * past games", or that it could not be saved; then there is no past game to open or share, so the
 * visibility and the replay link are left out (LiveGame also turns View board into Close).
 */
export function GameOverPanel(props: {
  result: GameResult;
  yourColor: Color;
  /** A game against the computer: its face and name in the headline. */
  bot?: BotView;
  onClose(): void;
  /** Under the result (a bot game: the notes and Play again). */
  children?: ReactNode;
  /** The close button's label: "View board" (default), or "Review" in a bot game. */
  closeLabel?: string;
  /** Next to it: "Back to lobby" by default; a bot game puts Change settings there. */
  footer?: ReactNode;
  /** A click on the dark area around the panel does what the close button does. */
  closeOnBackdrop?: boolean;
  /** The game's visibility and id: the badge, and the replay link of a public game. */
  visibility?: Visibility;
  gameId?: string;
  /** Whether the server saved the game (#221); undefined: not said (yet, or an older server). */
  saved?: boolean;
}) {
  const {
    result,
    yourColor,
    bot,
    onClose,
    children,
    closeLabel = 'View board',
    footer,
    closeOnBackdrop = false,
    visibility,
    gameId,
    saved,
  } = props;
  const won = result.winner === yourColor;
  const lost = result.winner !== null && !won;
  return (
    <div
      role="alertdialog"
      aria-label="Game over"
      // Escape (and the Android back button, which sends it) does what the close button does.
      onKeyDown={(event) => {
        if (event.key === 'Escape') onClose();
      }}
      // Only the dark area itself: a click inside the panel (its buttons) is not "outside".
      onClick={(event) => {
        if (closeOnBackdrop && event.target === event.currentTarget) onClose();
      }}
      className="absolute inset-0 z-10 flex items-center justify-center bg-black/55"
    >
      <div className="w-72 space-y-3 rounded-card bg-panel p-card text-center shadow-2xl">
        {bot && (
          <BotAvatar
            avatarKey={bot.characterId}
            size={64}
            className={`mx-auto ${
              lost
                ? 'motion-safe:animate-[character-wins_700ms_ease-out_2]'
                : won
                  ? 'motion-safe:animate-[character-loses_600ms_ease-out_forwards]'
                  : ''
            }`}
          />
        )}
        <p
          className={`text-3xl font-bold ${
            won ? 'text-green-400' : lost ? 'text-red-400' : 'text-amber-300'
          }`}
        >
          {bot ? botResultHeadline(result, yourColor, bot) : resultHeadline(result, yourColor)}
        </p>
        <p className="text-sm text-stone-300">{resultReason(result, yourColor)}</p>
        {saved === true && <p className="text-xs text-stone-400">Saved in your past games.</p>}
        {saved === false && (
          <Alert tone="warning">
            This game could not be saved, so it isn’t in your past games.
          </Alert>
        )}
        {visibility && saved !== false && (
          <div className="flex flex-col items-center gap-2">
            <SavedVisibility visibility={visibility} vsComputer={bot !== undefined} />
            {visibility === 'public' && gameId && (
              <CopyLinkButton
                url={publicReplayUrl(gameId)}
                label="Copy replay link"
                copiedLabel="Replay link copied"
              />
            )}
          </div>
        )}
        {children && <div className="flex flex-col items-center gap-2 pt-1">{children}</div>}
        <div className="flex justify-center gap-2 pt-1">
          <Button onClick={onClose} className="px-3">
            {closeLabel}
          </Button>
          {footer ?? (
            <Link
              to="/lobby"
              className={buttonClassName({ variant: 'primary', className: 'px-3' })}
            >
              Back to lobby
            </Link>
          )}
        </div>
      </div>
    </div>
  );
}

/** A public game's replay, as a full address to share (#182). */
function publicReplayUrl(gameId: string): string {
  return `${window.location.origin}/games/${encodeURIComponent(gameId)}/replay`;
}
