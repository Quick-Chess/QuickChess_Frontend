/**
 * Pieces Past games and the replay share for saved games (#61): the opponent's name (a person,
 * or the computer with its strength), and the Assisted badge (from entities/game: the live game
 * shows it too).
 */
import { botLabel, ComputerIcon, type BotView } from '../../../entities/game/index.ts';

export { AssistedBadge } from '../../../entities/game/index.ts';

/** "vs alice", or the computer's icon and "vs Stockfish · Level 5 (≈1650)". */
export function OpponentName(props: { name: string; bot: BotView | null }) {
  if (!props.bot) {
    return (
      <span>
        vs <span className="font-medium">{props.name}</span>
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-2">
      <ComputerIcon className="h-4 w-4" />
      <span>
        vs <span className="font-medium">{botLabel(props.bot)}</span>
      </span>
    </span>
  );
}
