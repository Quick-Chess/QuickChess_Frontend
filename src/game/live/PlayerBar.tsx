import { formatClock } from '../clock.ts';
import { type Color } from '../../entities/game/index.ts';
import { type Player } from '../../entities/player/index.ts';

/** One player's name, presence dot and clock, above or below the board. */

export function PlayerBar(props: {
  player: Player | null;
  color: Color;
  ms: number;
  running: boolean;
  you?: boolean;
  connected?: boolean;
  showPresence?: boolean;
}) {
  const { player, color, ms, running, you, connected, showPresence } = props;
  return (
    <div className="flex items-center justify-between rounded-md bg-stone-800 px-3 py-2">
      <div className="flex items-center gap-2">
        <span className="text-xl leading-none">{color === 'white' ? '♔' : '♚'}</span>
        {player ? (
          <span className="font-medium">
            {player.name}
            {you && <span className="text-stone-400"> — you</span>}
          </span>
        ) : (
          <span className="italic text-stone-400">waiting for opponent…</span>
        )}
        {showPresence && player && connected !== undefined && (
          <span
            title={connected ? 'Connected' : 'Disconnected'}
            className={`inline-block h-2.5 w-2.5 rounded-full ${connected ? 'bg-green-500' : 'bg-stone-500'}`}
          />
        )}
      </div>
      <span
        className={`rounded px-2 py-1 font-mono text-lg tabular-nums ${
          running
            ? ms < 30_000
              ? 'bg-red-600 text-white'
              : 'bg-stone-100 text-stone-900'
            : 'bg-stone-900 text-stone-400'
        }`}
      >
        {formatClock(ms)}
      </span>
    </div>
  );
}
