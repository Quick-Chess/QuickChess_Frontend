/**
 * /spectate (#203, Quick-Chess/QuickChess_Backend#243): the live games anyone signed in may watch
 * (Spectators On), as tiles: the players (or "Waiting for an opponent"), "vs computer" with its
 * name and level, the time control, the moves played and how many watch. **Spectate** opens the
 * game as a spectator at once (watchGameState: no "Watch this game?" question).
 *
 * - **Hide waiting games** (on by default, remembered on this device): games by link still
 *   waiting for their second player are left out.
 * - Refreshed every 10 s while visible and when the tab comes back (useSpectateList).
 * - A game that ended meanwhile: the game page says so (Past games' "Game not found").
 */
import { useState } from 'react';
import { Link } from 'react-router';
import {
  BotAvatar,
  botLabel,
  watchGameState,
  type SpectateTile,
} from '../../../entities/game/index.ts';
import { toUserMessage } from '../../../shared/lib/errors.ts';
import { Alert, buttonClassName, PageHeader, Spinner } from '../../../shared/ui/index.ts';
import { readHideWaiting, saveHideWaiting } from '../model/hideWaiting.ts';
import { useSpectateList } from '../model/useSpectateList.ts';

export default function SpectatePage() {
  const [hideWaiting, setHideWaiting] = useState(() => readHideWaiting());
  const list = useSpectateList(hideWaiting);

  function toggle() {
    const next = !hideWaiting;
    setHideWaiting(next);
    saveHideWaiting(next);
  }

  return (
    <section className="space-y-6">
      <PageHeader
        title="Spectate"
        description="Games being played right now that anyone can watch."
      />
      <div className="flex flex-wrap items-center gap-3">
        <button
          type="button"
          role="switch"
          aria-checked={hideWaiting}
          onClick={toggle}
          className="inline-flex items-center gap-2 text-sm"
        >
          <span
            aria-hidden="true"
            className={`inline-flex h-5 w-9 items-center rounded-full p-0.5 transition-colors ${
              hideWaiting ? 'bg-accent' : 'bg-stone-600'
            }`}
          >
            <span
              className={`size-4 rounded-full bg-white transition-transform ${
                hideWaiting ? 'translate-x-4' : ''
              }`}
            />
          </span>
          Hide waiting games
        </button>
        {list.isFetching && !list.isPending && <Spinner label="Refreshing…" />}
      </div>

      {list.isPending ? (
        <Spinner label="Loading games…" />
      ) : list.isError && !list.data ? (
        <Alert tone="error">{toUserMessage(list.error)}</Alert>
      ) : list.data && list.data.games.length === 0 ? (
        <p className="text-ink-muted">No games to watch right now.</p>
      ) : (
        <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3" aria-label="Games to watch">
          {list.data?.games.map((tile) => (
            <li key={tile.gameId}>
              <Tile tile={tile} />
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function Tile({ tile }: { tile: SpectateTile }) {
  const minutes = Math.round(tile.timeControl.initialMs / 60_000);
  const increment = Math.round(tile.timeControl.incrementMs / 1000);
  return (
    <article
      aria-label={`Game ${tile.gameId}`}
      className="flex h-full flex-col gap-3 rounded-card border border-line bg-panel p-4"
    >
      <div className="space-y-1">
        <Side color="White" tile={tile} />
        <Side color="Black" tile={tile} />
      </div>
      <p className="text-sm text-ink-muted">
        {minutes}+{increment}
        {' · '}
        {tile.status === 'waiting' ? 'Waiting for an opponent' : `${tile.moves} moves`}
        {' · '}
        {tile.spectators} watching
      </p>
      <Link
        to={`/game/${tile.gameId}`}
        state={watchGameState(tile.gameId)}
        className={buttonClassName({ variant: 'primary', className: 'mt-auto' })}
        aria-label={`Spectate game ${tile.gameId}`}
      >
        Spectate
      </Link>
    </article>
  );
}

function Side({ color, tile }: { color: 'White' | 'Black'; tile: SpectateTile }) {
  const seat = color === 'White' ? tile.white : tile.black;
  const isBot = tile.bot?.color === color.toLowerCase();
  return (
    <p className="flex items-center gap-2">
      <span aria-hidden="true">{color === 'White' ? '♔' : '♚'}</span>
      {isBot && tile.bot ? (
        <span className="inline-flex items-center gap-2">
          <BotAvatar avatarKey={tile.bot.characterId} size={20} label="Computer" />
          <span>
            {botLabel(tile.bot)} <span className="text-xs text-ink-muted">(vs computer)</span>
          </span>
        </span>
      ) : seat ? (
        <span className="font-medium">{seat.name}</span>
      ) : (
        <span className="italic text-stone-400">Waiting for an opponent</span>
      )}
    </p>
  );
}
