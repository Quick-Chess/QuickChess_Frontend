import {
  BotAvatar,
  type BotView,
  type Color,
  clockUrgency,
  formatClock,
} from '../../../entities/game/index.ts';
import { PlayerLink, type Player } from '../../../entities/player/index.ts';

/**
 * One player's name, presence dot and clock, above or below the board. The computer's side
 * (`bot`, #60): its character's face (#127), name and ≈Elo, and never a presence dot; while it
 * thinks, a soft pulse around the face (the words are in BotThinking, under the bar). A person's
 * name opens their profile (#182).
 */

const CLOCK_RUNNING = {
  normal: 'bg-stone-100 text-stone-900',
  low: 'bg-amber-400 text-stone-900',
  critical: 'bg-red-600 text-white animate-pulse motion-reduce:animate-none',
};
const CLOCK_STOPPED = {
  normal: 'bg-stone-900 text-stone-400',
  low: 'bg-stone-900 text-amber-300',
  critical: 'bg-stone-900 text-red-400',
};

export function PlayerBar(props: {
  player: Player | null;
  color: Color;
  ms: number;
  running: boolean;
  you?: boolean;
  connected?: boolean;
  showPresence?: boolean;
  /** This side is the computer. */
  bot?: BotView;
  /** The computer is thinking about its move. */
  thinking?: boolean;
}) {
  const { player, color, ms, running, you, connected, showPresence, bot, thinking } = props;
  const urgency = clockUrgency(ms);
  return (
    <div className="flex items-center justify-between gap-2 rounded-md bg-stone-800 px-3 py-2">
      <div className="flex min-w-0 items-center gap-2">
        <span className="text-xl leading-none">{color === 'white' ? '♔' : '♚'}</span>
        {bot ? (
          <span className="flex min-w-0 items-center gap-2">
            <span
              data-thinking={thinking ? 'true' : undefined}
              className={`rounded-full ${thinking ? 'ring-2 ring-accent motion-safe:animate-pulse' : ''}`}
            >
              <BotAvatar avatarKey={bot.characterId} size={32} label="Computer" />
            </span>
            <span className="truncate font-medium">{bot.name}</span>
            <span className="shrink-0 text-sm text-stone-400">
              {bot.elo === null ? 'full strength' : `≈${bot.elo}`}
            </span>
          </span>
        ) : player ? (
          <span className="truncate">
            <PlayerLink name={player.name} />
            {you && <span className="text-stone-400"> — you</span>}
          </span>
        ) : (
          <span className="italic text-stone-400">waiting for opponent…</span>
        )}
        {showPresence && !bot && player && connected !== undefined && (
          <span
            title={connected ? 'Connected' : 'Disconnected'}
            className={`inline-block h-2.5 w-2.5 rounded-full ${connected ? 'bg-green-500' : 'bg-stone-500'}`}
          />
        )}
      </div>
      <span
        data-urgency={urgency}
        className={`shrink-0 rounded px-2 py-1 font-mono text-lg tabular-nums ${
          running ? CLOCK_RUNNING[urgency] : CLOCK_STOPPED[urgency]
        }`}
      >
        {formatClock(ms)}
      </span>
    </div>
  );
}
