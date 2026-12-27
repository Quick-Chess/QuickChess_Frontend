/**
 * Pieces Past games and the replay share for saved games (#61): the opponent's name (a person,
 * or the computer with its strength), and the Assisted badge (from entities/game: the live game
 * shows it too).
 */
import { BotAvatar, botLabel, type BotView } from '../../../entities/game/index.ts';
import { PlayerLink } from '../../../entities/player/index.ts';

export { AssistedBadge } from '../../../entities/game/index.ts';

/**
 * "vs alice", or the computer's face (#127) and "vs Vera · Level 5 (≈1650)". `link`: a person's
 * name opens their profile (#182); not inside a row that is itself a link.
 */
export function OpponentName(props: { name: string; bot: BotView | null; link?: boolean }) {
  if (!props.bot) {
    return (
      <span>
        vs{' '}
        {props.link ? (
          <PlayerLink name={props.name} />
        ) : (
          <span className="font-medium">{props.name}</span>
        )}
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-2">
      <BotAvatar avatarKey={props.bot.characterId} size={24} label="Computer" />
      <span>
        vs <span className="font-medium">{botLabel(props.bot)}</span>
      </span>
    </span>
  );
}
