/**
 * A public game's replay (/games/:gameId/replay; #182, Quick-Chess/QuickChess_Backend#202), for
 * anyone signed in. Read-only: the board, stepping (the buttons, ← → Home End, and a swipe on
 * phones), the moves, the players (a username opens the profile; the computer and an account
 * that is banned or gone are plain text), the result, time control, date and Assisted.
 *
 * **No analysis and no PGN here**: analysis is for a game's own players. One of them (`youPlayed`,
 * a public or private game) goes to their own Past games page instead, which has it.
 *
 * A 404 (unknown, or someone else's private game: the same answer) → "This game isn't available".
 * A game that ended a moment ago may not be saved yet: the 404 is retried once.
 */
import { useQuery } from '@tanstack/react-query';
import { useRef, type TouchEvent } from 'react';
import { Link, Navigate, useParams } from 'react-router';
import {
  AssistedBadge,
  BotAvatar,
  botLabel,
  clocksAt,
  formatClock,
  GameBoard,
  MoveReplay,
  pastGameLink,
  playerKeys,
  playersApi,
  resultReason,
  SavedVisibility,
  spectatorHeadline,
  timeControlText,
  useReplay,
  type Color,
  type PublicGame,
} from '../../../entities/game/index.ts';
import { PlayerLink } from '../../../entities/player/index.ts';
import { ApiError, shouldRetry } from '../../../shared/api/index.ts';
import { countOf } from '../../../shared/lib/plural.ts';
import { useDocumentTitle } from '../../../shared/lib/useDocumentTitle.ts';
import { Alert, buttonClassName } from '../../../shared/ui/index.ts';

/** A 404 is asked once more (a game saved a moment ago); other errors follow the app's rule. */
const RETRY_DELAY_MS = 1000;

export default function PublicReplayRoute() {
  const { gameId = '' } = useParams();
  return <PublicReplayPage key={gameId} gameId={gameId} />;
}

function PublicReplayPage({ gameId }: { gameId: string }) {
  const replay = useQuery({
    queryKey: playerKeys.publicGame(gameId),
    queryFn: () => playersApi.publicGame(gameId),
    // A saved game never changes.
    staleTime: Infinity,
    retry: (failures, error) => (isNotFound(error) ? failures < 1 : shouldRetry(failures, error)),
    retryDelay: RETRY_DELAY_MS,
  });

  if (replay.isPending) return <p className="text-ink-subtle">Opening game…</p>;
  if (replay.isError) {
    return (
      <Unavailable
        text={
          isNotFound(replay.error)
            ? 'This game isn’t available.'
            : 'Could not load the game. Please try again.'
        }
      />
    );
  }
  // Your own game: your Past games page has the analysis.
  if (replay.data.youPlayed) return <Navigate to={pastGameLink(gameId)} replace />;
  return <Replay game={replay.data} />;
}

function isNotFound(error: unknown): boolean {
  return error instanceof ApiError && error.status === 404;
}

function Unavailable({ text }: { text: string }) {
  return (
    <section className="space-y-4">
      <h1 className="text-2xl font-semibold">Game replay</h1>
      <Alert tone="error" small={false}>
        {text}
      </Alert>
      <Link to="/lobby" className={buttonClassName()}>
        Back to lobby
      </Link>
    </section>
  );
}

/** A horizontal swipe of at least this many pixels steps one move (left: next). */
const SWIPE_PX = 40;

function Replay({ game }: { game: PublicGame }) {
  const { ply, lastPly, go, fen, lastMove } = useReplay(game.moves, game.finalFen);
  useDocumentTitle(`${nameOf(game, 'white')} vs ${nameOf(game, 'black')} · QuickChess`);

  const clocks = clocksAt(
    game.moves,
    game.timeControl.initialMs,
    { white: game.finalClock.whiteMs, black: game.finalClock.blackMs },
    ply,
  );
  // White at the bottom, unless the computer played White (then its opponent is at the bottom).
  const bottom: Color = game.bot?.color === 'white' ? 'black' : 'white';
  const top: Color = bottom === 'white' ? 'black' : 'white';

  const touch = useRef<{ x: number; y: number } | null>(null);
  const onTouchStart = (event: TouchEvent) => {
    const t = event.touches[0];
    touch.current = t ? { x: t.clientX, y: t.clientY } : null;
  };
  const onTouchEnd = (event: TouchEvent) => {
    const start = touch.current;
    const t = event.changedTouches[0];
    touch.current = null;
    if (!start || !t) return;
    const dx = t.clientX - start.x;
    if (Math.abs(dx) < SWIPE_PX || Math.abs(dx) < Math.abs(t.clientY - start.y)) return;
    go(dx < 0 ? ply + 1 : ply - 1);
  };

  return (
    <section className="grid gap-6 md:grid-cols-[minmax(0,560px)_minmax(0,1fr)]">
      <div className="space-y-3">
        <Side game={game} color={top} ms={clocks[top]} />
        <div data-testid="replay-board" onTouchStart={onTouchStart} onTouchEnd={onTouchEnd}>
          <GameBoard
            fen={fen}
            orientation={bottom}
            canMoveAs={null}
            lastMove={lastMove}
            onMove={() => {}}
          />
        </div>
        <Side game={game} color={bottom} ms={clocks[bottom]} />
        {game.moves.length > 0 && (
          <MoveReplay moves={game.moves} ply={ply} lastPly={lastPly} onSelect={go} />
        )}
      </div>

      <div className="space-y-4">
        <div className="space-y-2">
          <h1 className="text-xl font-semibold">
            <Name game={game} color="white" /> vs <Name game={game} color="black" />
          </h1>
          <p className="flex flex-wrap items-center gap-2">
            <SavedVisibility visibility={game.visibility} vsComputer={game.bot !== null} />
            {game.assisted && <AssistedBadge />}
          </p>
        </div>

        <div className="space-y-1 rounded-md bg-stone-800 px-4 py-3">
          <p className="text-2xl font-bold text-amber-300">{spectatorHeadline(game.result)}</p>
          <p className="text-sm text-stone-300">{resultReason(game.result, null)}</p>
          <p className="text-xs text-stone-400">
            {new Date(game.endedAt).toLocaleString()} · {countOf(game.movesPlayed, 'move')} ·{' '}
            {timeControlText(game.timeControl)}
          </p>
        </div>

        {game.moves.length === 0 && (
          <Alert announce={false}>No moves were played in this game.</Alert>
        )}
        <p className="text-sm text-ink-muted">Only the players can analyse a game.</p>
      </div>
    </section>
  );
}

const nameOf = (game: PublicGame, color: Color) =>
  game.bot?.color === color ? botLabel(game.bot) : game[color].name;

/** A username that opens the profile; the computer, or no profile to open: plain text. */
function Name({ game, color }: { game: PublicGame; color: Color }) {
  if (game.bot?.color === color) return <span>{botLabel(game.bot)}</span>;
  return <PlayerLink name={game[color].name} profile={game[color].profile} />;
}

function Side({ game, color, ms }: { game: PublicGame; color: Color; ms: number }) {
  const bot = game.bot?.color === color ? game.bot : null;
  return (
    <div className="flex items-center justify-between rounded-md bg-stone-800 px-3 py-2">
      <span className="flex items-center gap-2">
        <span className="text-xl leading-none" aria-label={color === 'white' ? 'White' : 'Black'}>
          {color === 'white' ? '♔' : '♚'}
        </span>
        {bot && <BotAvatar avatarKey={bot.characterId} size={32} label="Computer" />}
        <Name game={game} color={color} />
      </span>
      <span className="rounded bg-stone-900 px-2 py-1 font-mono text-lg tabular-nums text-stone-300">
        {formatClock(ms)}
      </span>
    </div>
  );
}
