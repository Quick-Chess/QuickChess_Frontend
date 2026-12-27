/**
 * The popup for "you already have a game" (frontend #163; backend #175: one game per player,
 * waiting for an opponent or being played, against a person or the computer). Shown when the
 * server refuses with 409 GAME_IN_PROGRESS (creating, joining, opening someone else's game) or
 * closes a spectator's connection with 4431. It only leads to your game: to end that game, you
 * resign or cancel it on its own page.
 */
import { useNavigate } from 'react-router';
import { AlertDialog } from '../../../shared/ui/index.ts';
import type { GameInProgress } from '../model/gameInProgress.ts';

const TEXTS = {
  waiting: {
    title: 'You already have a game waiting for an opponent',
    description: 'One game at a time. To start or watch another, cancel it on its page first.',
    confirm: 'Switch to it',
  },
  active: {
    title: 'You have a game in progress',
    description:
      "One game at a time. Finish it first: if you're away from it for more than a minute, you lose.",
    confirm: 'Go back to it',
  },
} as const;

export function GameInProgressDialog(props: {
  /** Your game; undefined: closed. */
  game: GameInProgress | undefined;
  onClose(): void;
}) {
  const { game, onClose } = props;
  const navigate = useNavigate();
  const texts = TEXTS[game?.status ?? 'active'];
  return (
    <AlertDialog
      open={game !== undefined}
      title={texts.title}
      description={texts.description}
      cancelLabel="Not now"
      confirmLabel={texts.confirm}
      confirmVariant="primary"
      onClose={onClose}
      onConfirm={() => {
        if (!game) return;
        onClose();
        navigate(`/game/${game.gameId}`);
      }}
    />
  );
}
