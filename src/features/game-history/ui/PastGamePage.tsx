/**
 * One past game, read-only (/past-games/:gameId): the board, both players with their clocks,
 * the result, and the moves to step through.
 *
 * Stepping: ⏮ ◀ ▶ ⏭ buttons, the arrow keys (← → Home End), or clicking a move in the move
 * strip under the board (one scrolling line, current move kept in the middle).
 * The positions are computed here from the saved moves with chess.js (the server stores the
 * moves, not every position). The clocks show each side's time after its last move so far.
 *
 * A game against the computer (#61): its side shows the computer's icon, name and strength,
 * and the header says who you played and whether it counts (assisted or aborted games don't).
 *
 * Opened right after a game ended (View board, or a finished game's /game/<id>;
 * Quick-Chess/QuickChess_Backend#177): the backend saves the game in the background, so it may not
 * be there yet. Then a 404 is asked once more after a second; still missing → "Game not found.
 * Try refreshing the page." Opened from the list, a game is already saved: no second request.
 */
import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { useLocation, useParams } from 'react-router';
import {
  gameKeys,
  gamesApi,
  isJustFinished,
  type Color,
  type BotView,
  type PastGame,
  ComputerIcon,
  botLabel,
  resultHeadline,
  resultReason,
  MoveReplay,
  clocksAt,
  useReplay,
  formatClock,
  GameBoard,
} from '../../../entities/game/index.ts';
import { type Player } from '../../../entities/player/index.ts';
import { ApiError } from '../../../shared/api/index.ts';
import { Alert, Badge } from '../../../shared/ui/index.ts';
import { AssistedBadge, OpponentName } from './SavedGameParts.tsx';

export default function PastGameRoute() {
  const { gameId = '' } = useParams();
  return <PastGamePage key={gameId} gameId={gameId} />;
}

/** Right after the end: how long before asking for a game that isn't saved yet once more. */
const SAVE_RETRY_DELAY_MS = 1000;

function PastGamePage({ gameId }: { gameId: string }) {
  // Read once: the router state of the navigation that opened this page.
  const location = useLocation();
  const [justFinished] = useState(() => isJustFinished(location.state));
  // A saved game never changes: once loaded, it stays (a 401 logs out, shared/api/queryClient.ts).
  const saved = useQuery({
    queryKey: gameKeys.past(gameId),
    queryFn: () => gamesApi.pastGame(gameId),
    staleTime: Infinity,
    // One more request for a just-finished game that isn't saved yet; nothing else is retried.
    retry: (failures, error) => justFinished && isNotFound(error) && failures < 1,
    retryDelay: SAVE_RETRY_DELAY_MS,
  });

  if (saved.isPending) return <p className="text-stone-400">Opening game…</p>;
  if (saved.isError) {
    const text = isNotFound(saved.error)
      ? 'Game not found. Try refreshing the page.'
      : 'Could not load the game. Please try again.';
    return <Message gameId={gameId} text={text} />;
  }
  return <Replay game={saved.data} />;
}

/** 404: not one of your saved games (or not saved yet). */
function isNotFound(error: unknown): boolean {
  return error instanceof ApiError && error.status === 404;
}

function Message({ gameId, text }: { gameId: string; text: string }) {
  return (
    <section className="space-y-4">
      <h1 className="text-2xl font-semibold">
        Game <span className="font-mono">{gameId}</span>
      </h1>
      <Alert tone="error" small={false}>
        {text}
      </Alert>
    </section>
  );
}

// ── The replay ───────────────────────────────────────────────────────────────

function Replay({ game }: { game: PastGame }) {
  const { ply, lastPly, go, fen, lastMove } = useReplay(game.moves, game.finalFen);

  const yourColor = game.yourColor;
  const opponentColor: Color = yourColor === 'white' ? 'black' : 'white';
  const clocks = clocksAt(
    game.moves,
    game.timeControl.initialMs,
    { white: game.finalClock.whiteMs, black: game.finalClock.blackMs },
    ply,
  );
  const hasMoves = game.moves.length > 0;

  const won = game.outcome === 'win';
  const lost = game.outcome === 'loss';

  return (
    <section className="grid gap-6 md:grid-cols-[minmax(0,560px)_minmax(0,1fr)]">
      <div className="space-y-3">
        <PlayerBar
          player={game[opponentColor]}
          color={opponentColor}
          ms={clocks[opponentColor]}
          bot={game.bot ?? undefined}
        />
        <GameBoard
          fen={fen}
          orientation={yourColor}
          canMoveAs={null}
          lastMove={lastMove}
          onMove={() => {}}
        />
        <PlayerBar player={game[yourColor]} color={yourColor} ms={clocks[yourColor]} you />

        {hasMoves && <MoveReplay moves={game.moves} ply={ply} lastPly={lastPly} onSelect={go} />}
      </div>

      <div className="space-y-4">
        <div className="space-y-2">
          <h1 className="text-xl font-semibold">
            Game <span className="font-mono">{game.gameId}</span>
          </h1>
          <p className="flex flex-wrap items-center gap-2 text-stone-300">
            <OpponentName name={game[opponentColor].name} bot={game.bot} />
            {game.outcome === 'aborted' && <Badge className="uppercase">Aborted</Badge>}
            {game.assisted && <AssistedBadge />}
          </p>
        </div>

        <div className="space-y-1 rounded-md bg-stone-800 px-4 py-3">
          <p
            className={`text-2xl font-bold ${
              won ? 'text-green-400' : lost ? 'text-red-400' : 'text-amber-300'
            }`}
          >
            {resultHeadline(game.result, yourColor)}
          </p>
          <p className="text-sm text-stone-300">{resultReason(game.result, yourColor)}</p>
          <p className="text-xs text-stone-400">
            {new Date(game.endedAt).toLocaleString()} · {game.movesPlayed} moves ·{' '}
            {Math.round(game.timeControl.initialMs / 60_000)} min
            {game.timeControl.incrementMs > 0 && ` + ${game.timeControl.incrementMs / 1000} s`}
          </p>
        </div>

        {game.bot && (game.assisted || game.outcome === 'aborted') && (
          <p className="text-sm text-stone-400">
            {game.outcome === 'aborted'
              ? "Aborted games don't count in your record."
              : `${helpUsed(game)}, so this game doesn't count in your record.`}
          </p>
        )}

        {!hasMoves && <Alert announce={false}>No moves were played in this game.</Alert>}
      </div>
    </section>
  );
}

/** "2 takebacks", "1 hint", "1 takeback and 3 hints": what made a game assisted. */
function helpUsed(game: PastGame): string {
  const parts = [
    game.takebacks > 0 && `${game.takebacks} ${game.takebacks === 1 ? 'takeback' : 'takebacks'}`,
    game.hintsUsed > 0 && `${game.hintsUsed} ${game.hintsUsed === 1 ? 'hint' : 'hints'}`,
  ].filter(Boolean);
  return parts.length > 0 ? `Played with ${parts.join(' and ')}` : 'Takebacks or hints were used';
}

function PlayerBar(props: {
  player: Player;
  color: Color;
  ms: number;
  you?: boolean;
  bot?: BotView;
}) {
  const { player, color, ms, you, bot } = props;
  return (
    <div className="flex items-center justify-between rounded-md bg-stone-800 px-3 py-2">
      <span className="flex items-center gap-2">
        <span className="text-xl leading-none">{color === 'white' ? '♔' : '♚'}</span>
        {bot ? (
          <span className="flex items-center gap-2">
            <ComputerIcon />
            <span className="font-medium">{botLabel(bot)}</span>
          </span>
        ) : (
          <span className="font-medium">
            {player.name}
            {you && <span className="text-stone-400"> — you</span>}
          </span>
        )}
      </span>
      <span className="rounded bg-stone-900 px-2 py-1 font-mono text-lg tabular-nums text-stone-300">
        {formatClock(ms)}
      </span>
    </div>
  );
}
