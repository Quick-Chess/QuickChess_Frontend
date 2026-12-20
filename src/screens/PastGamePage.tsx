/**
 * One past game, read-only (/past-games/:gameId): the board, both players with their clocks,
 * the result, and the moves to step through.
 *
 * Stepping: ⏮ ◀ ▶ ⏭ buttons, the arrow keys (← → Home End), or clicking a move in the move
 * strip under the board (one scrolling line, current move kept in the middle).
 * The positions are computed here from the saved moves with chess.js (the server stores the
 * moves, not every position). The clocks show each side's time after its last move so far.
 */
import { useEffect, useState } from 'react';
import { useParams } from 'react-router';
import { formatClock } from '../game/clock.ts';
import { GameBoard } from '../game/GameBoard.tsx';
import { resultHeadline, resultReason } from '../game/gameText.ts';
import { MoveReplay } from '../game/MoveReplay.tsx';
import { clocksAt, useReplay } from '../game/replay.ts';
import { useSession } from '../session/session.ts';
import { gamesApi, type Color, type PastGame } from '../entities/game/index.ts';
import { type Player } from '../entities/player/index.ts';
import { ApiError, isSessionRejected } from '../shared/api/index.ts';

type Load =
  { state: 'loading' } | { state: 'error'; message: string } | { state: 'ready'; game: PastGame };

export default function PastGameRoute() {
  const { gameId = '' } = useParams();
  return <PastGamePage key={gameId} gameId={gameId} />;
}

function PastGamePage({ gameId }: { gameId: string }) {
  const { logout } = useSession();
  const [load, setLoad] = useState<Load>({ state: 'loading' });

  useEffect(() => {
    let cancelled = false;
    gamesApi.pastGame(gameId).then(
      (game) => {
        if (!cancelled) setLoad({ state: 'ready', game });
      },
      (error: unknown) => {
        if (cancelled) return;
        if (isSessionRejected(error)) logout();
        else if (error instanceof ApiError && error.status === 404)
          setLoad({ state: 'error', message: 'This game is not in your past games.' });
        else setLoad({ state: 'error', message: 'Could not load the game. Please try again.' });
      },
    );
    return () => {
      cancelled = true;
    };
  }, [gameId, logout]);

  if (load.state === 'loading') return <p className="text-stone-400">Opening game…</p>;
  if (load.state === 'error') return <Message gameId={gameId} text={load.message} />;
  return <Replay game={load.game} />;
}

function Message({ gameId, text }: { gameId: string; text: string }) {
  return (
    <section className="space-y-4">
      <h1 className="text-2xl font-semibold">
        Game <span className="font-mono">{gameId}</span>
      </h1>
      <p className="rounded-md bg-red-950 px-3 py-2 text-red-300">{text}</p>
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
          <p className="text-xs text-stone-500">
            {new Date(game.endedAt).toLocaleString()} · {game.movesPlayed} moves ·{' '}
            {Math.round(game.timeControl.initialMs / 60_000)} min
            {game.timeControl.incrementMs > 0 && ` + ${game.timeControl.incrementMs / 1000} s`}
          </p>
        </div>

        {!hasMoves && (
          <p className="rounded-md bg-stone-800 px-3 py-2 text-sm text-stone-300">
            No moves were played in this game.
          </p>
        )}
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
