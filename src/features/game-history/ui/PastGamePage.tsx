/**
 * One past game, read-only (/past-games/:gameId): the board, both players with their clocks,
 * the result, and the moves to step through.
 *
 * Stepping: ⏮ ◀ ▶ ⏭ buttons, the arrow keys (← → Home End), or clicking a move in the move
 * strip under the board (one scrolling line, current move kept in the middle).
 * The positions are computed here from the saved moves with chess.js (the server stores the
 * moves, not every position). The clocks show each side's time after its last move so far.
 */
import { useQuery } from '@tanstack/react-query';
import { useParams } from 'react-router';
import { formatClock } from '../../../game/clock.ts';
import { GameBoard } from '../../../game/GameBoard.tsx';
import {
  gameKeys,
  gamesApi,
  type Color,
  type PastGame,
  resultHeadline,
  resultReason,
  MoveReplay,
  clocksAt,
  useReplay,
} from '../../../entities/game/index.ts';
import { type Player } from '../../../entities/player/index.ts';
import { ApiError } from '../../../shared/api/index.ts';
import { Alert } from '../../../shared/ui/index.ts';

export default function PastGameRoute() {
  const { gameId = '' } = useParams();
  return <PastGamePage key={gameId} gameId={gameId} />;
}

function PastGamePage({ gameId }: { gameId: string }) {
  // A saved game never changes: once loaded, it stays (a 401 logs out, shared/api/queryClient.ts).
  const saved = useQuery({
    queryKey: gameKeys.past(gameId),
    queryFn: () => gamesApi.pastGame(gameId),
    staleTime: Infinity,
  });

  if (saved.isPending) return <p className="text-stone-400">Opening game…</p>;
  if (saved.isError) {
    const notYours = saved.error instanceof ApiError && saved.error.status === 404;
    const text = notYours
      ? 'This game is not in your past games.'
      : 'Could not load the game. Please try again.';
    return <Message gameId={gameId} text={text} />;
  }
  return <Replay game={saved.data} />;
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
        <PlayerBar player={game[opponentColor]} color={opponentColor} ms={clocks[opponentColor]} />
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
        <h1 className="text-xl font-semibold">
          Game <span className="font-mono">{game.gameId}</span>
        </h1>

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

        {!hasMoves && <Alert announce={false}>No moves were played in this game.</Alert>}
      </div>
    </section>
  );
}

function PlayerBar(props: { player: Player; color: Color; ms: number; you?: boolean }) {
  const { player, color, ms, you } = props;
  return (
    <div className="flex items-center justify-between rounded-md bg-stone-800 px-3 py-2">
      <span className="flex items-center gap-2">
        <span className="text-xl leading-none">{color === 'white' ? '♔' : '♚'}</span>
        <span className="font-medium">
          {player.name}
          {you && <span className="text-stone-400"> — you</span>}
        </span>
      </span>
      <span className="rounded bg-stone-900 px-2 py-1 font-mono text-lg tabular-nums text-stone-300">
        {formatClock(ms)}
      </span>
    </div>
  );
}
