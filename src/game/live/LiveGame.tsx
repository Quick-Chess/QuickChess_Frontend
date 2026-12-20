/**
 * The live part of the game page: the board, clocks and controls, kept up to date over the
 * game's WebSocket connection (useGameSocket). Opened by screens/GamePage.tsx after the HTTP join.
 */
import { Chess } from 'chess.js';
import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { Confetti } from '../../components/Confetti.tsx';
import { CreateGameForm } from '../../components/CreateGameForm.tsx';
import { clockMsLeft, disconnectMsLeft, firstMoveMsLeft, useNow } from '../clock.ts';
import { GameBoard } from '../GameBoard.tsx';
import { statusText, youAreInCheck } from '../gameText.ts';
import { MoveReplay } from '../MoveReplay.tsx';
import { clocksAt, useReplay } from '../replay.ts';
import { playSound } from '../sounds.ts';
import { isFinalStatus, useGameSocket, type GameSnapshot } from '../useGameSocket.ts';
import { DrawControls, RematchControls } from './GameControls.tsx';
import { ConnectionBadge, CopyLinkButton, SoundToggle } from './GameHeaderButtons.tsx';
import { GameOverPanel } from './GameOverPanel.tsx';
import { LeaveWaitingGameGuard } from './LeaveWaitingGameGuard.tsx';
import { PlayerBar } from './PlayerBar.tsx';
import { useGameSounds } from './useGameSounds.ts';
import { useOneShotActions } from './useOneShotActions.ts';
import { type Color, type PromotionPiece } from '../../entities/game/index.ts';
import { toUserMessage } from '../../shared/lib/errors.ts';

/** A move shown on the board before the server confirms it (see `displayFen`). */
interface PendingMove {
  fen: string;
  /** Number of moves in the game when it was made. */
  base: number;
  /** performance.now() when it was sent. */
  at: number;
}

export function LiveGame(props: {
  gameId: string;
  initial: GameSnapshot;
  onAuthFailed(): void;
  /** The connection says the game isn't live (4404) or isn't yours (4403): the page takes over. */
  onGone(reason: 'not-found' | 'forbidden'): void;
}) {
  const socket = useOneShotActions(useGameSocket(props));
  const { game, yourColor, receivedAt } = socket.snapshot;
  const opponentColor: Color = yourColor === 'white' ? 'black' : 'white';

  const { status } = socket;
  const { onGone } = props;
  useEffect(() => {
    if (status === 'not-found' || status === 'forbidden') onGone(status);
  }, [status, onGone]);
  // The game left server memory (4000) before anyone joined (e.g. the 4-hour cleanup). After a
  // finished game the result stays on screen instead (with "View in past games").
  const closedWhileWaiting = status === 'ended' && game.status === 'waiting';
  // Ended for good (e.g. 4429 in the middle of a game): no moves or actions can be sent any
  // more, so the board and the buttons are locked instead of failing one by one.
  const connectionEnded = isFinalStatus(status);

  const [pending, setPending] = useState<PendingMove>();
  const [confirmResign, setConfirmResign] = useState(false);
  const [resultClosed, setResultClosed] = useState(false);

  // Did the game end while this page was open? Then: sound and (for the winner) confetti.
  // Opening an already finished game (e.g. from "Your recent games") stays quiet.
  const [openedStatus] = useState(game.status);
  const endedLive = openedStatus !== 'finished' && game.status === 'finished';
  const youWon = game.result?.winner === yourColor;

  useGameSounds(game, yourColor);

  // Rematch accepted (by either player) → go to the new game. (The server removes the
  // finished game at that moment, so it can never be opened again with a rematch set.)
  const navigate = useNavigate();
  const nextGameId = game.rematch.nextGameId;
  useEffect(() => {
    if (nextGameId) navigate(`/game/${nextGameId}`);
  }, [nextGameId, navigate]);

  const ticking = game.status === 'active';
  const now = useNow(ticking);

  // The latest refused action, until the next state from the server.
  const error = socket.error && socket.error.at > receivedAt ? socket.error : undefined;

  // A move is shown at once (as the board already shows it after a drag). It is replaced by the
  // server's position as soon as that arrives, and dropped if the server refuses the move.
  // (socket.error, not `error`: a refusal stays a refusal even after a newer state arrives.)
  const pendingIsCurrent =
    pending &&
    pending.base === game.moves.length &&
    !(socket.error && socket.error.at > pending.at);
  const displayFen = pendingIsCurrent ? pending.fen : game.fen;

  const myTurn =
    game.status === 'active' && game.turn === yourColor && !pendingIsCurrent && !connectionEnded;
  const last = game.moves.at(-1);

  // After the end, "View board" closes the result panel: then the moves can be stepped
  // through under the board, as in a past game's replay.
  const reviewing = game.status === 'finished' && resultClosed;
  const replay = useReplay(game.moves, game.fen, reviewing);
  const clockOf = (color: Color) =>
    reviewing
      ? clocksAt(
          game.moves,
          game.timeControl.initialMs,
          {
            white: clockMsLeft(game, 'white', receivedAt, now),
            black: clockMsLeft(game, 'black', receivedAt, now),
          },
          replay.ply,
        )[color]
      : clockMsLeft(game, color, receivedAt, now);

  function onMove(from: string, to: string, promotion?: PromotionPiece) {
    const fen = fenAfter(game.fen, from, to, promotion);
    if (fen) setPending({ fen, base: game.moves.length, at: performance.now() });
    socket.move(from, to, promotion);
  }

  const firstMoveLeft = firstMoveMsLeft(game, receivedAt, now);

  // Disconnects: the opponent's countdown to come back (or lose).
  const opponentAwayLeft = disconnectMsLeft(game, opponentColor, receivedAt, now);
  const youAreAway = game.status === 'active' && socket.status === 'reconnecting';

  // The opponent offered a draw and it's waiting for your answer.
  const answeringDraw = game.drawOffer === opponentColor;

  const opponentAway = opponentAwayLeft !== undefined;
  useEffect(() => {
    if (opponentAway) playSound('check');
  }, [opponentAway]);

  return (
    <section className="grid gap-6 md:grid-cols-[minmax(0,560px)_minmax(0,1fr)]">
      {/* A closed game has nothing left to cancel: leaving it asks nothing. */}
      <LeaveWaitingGameGuard
        gameId={props.gameId}
        waiting={game.status === 'waiting' && !closedWhileWaiting}
      />
      {/* ── Board ─────────────────────────────────────────────────────── */}
      <div className="space-y-3">
        <PlayerBar
          player={game[opponentColor]}
          color={opponentColor}
          ms={clockOf(opponentColor)}
          running={game.clock.running === opponentColor}
          connected={socket.opponentConnected}
          showPresence
        />
        <div className="relative">
          <GameBoard
            fen={reviewing ? replay.fen : displayFen}
            orientation={yourColor}
            canMoveAs={myTurn ? yourColor : null}
            lastMove={reviewing ? replay.lastMove : last && { from: last.from, to: last.to }}
            onMove={onMove}
          />
          {game.status === 'finished' && game.result && !resultClosed && (
            <GameOverPanel
              result={game.result}
              yourColor={yourColor}
              onClose={() => setResultClosed(true)}
            >
              <RematchControls
                game={game}
                yourColor={yourColor}
                socket={socket}
                connectionEnded={connectionEnded}
              />
            </GameOverPanel>
          )}
        </div>
        <PlayerBar
          player={game[yourColor]}
          color={yourColor}
          ms={clockOf(yourColor)}
          running={game.clock.running === yourColor}
          you
        />

        {reviewing && game.moves.length > 0 && (
          <MoveReplay
            moves={game.moves}
            ply={replay.ply}
            lastPly={replay.lastPly}
            onSelect={replay.go}
          />
        )}

        {/* Under the board, where the player is looking: the connection notices. */}
        {opponentAwayLeft !== undefined && (
          <p
            role="alert"
            className="rounded-md bg-amber-500/15 px-3 py-2 text-sm font-semibold text-amber-200"
          >
            {`${cap(opponentColor)} disconnected. Waiting for them to reconnect… (${Math.ceil(
              opponentAwayLeft / 1000,
            )} s)`}
          </p>
        )}
        {youAreAway && (
          <p
            role="alert"
            className="rounded-md bg-red-900/70 px-3 py-2 text-sm font-semibold text-red-100"
          >
            Connection lost. Reconnecting… If you're not back within 1 minute, you lose.
          </p>
        )}
        {status === 'limited' && (
          <p
            role="alert"
            className="rounded-md bg-red-900/70 px-3 py-2 text-sm font-semibold text-red-100"
          >
            Too many actions or open tabs. Wait a moment and reload the page.
            {/* The server's 1-minute away rule runs once no tab of yours has the game open. */}
            {game.status === 'active' &&
              " If no other tab has this game open, you lose unless you're back within 1 minute."}
          </p>
        )}
        {closedWhileWaiting && (
          <p role="alert" className="rounded-md bg-stone-800 px-3 py-2 text-sm">
            This game was closed.{' '}
            <Link to="/lobby" className="text-amber-400 underline">
              Start a new one from the lobby
            </Link>
            .
          </p>
        )}
      </div>

      {/* ── Side panel ────────────────────────────────────────────────── */}
      <div className="space-y-4">
        <div className="flex flex-wrap items-center gap-3">
          <h1 className="text-xl font-semibold">
            Game <span className="font-mono">{game.gameId}</span>
          </h1>
          {/* The link of a closed game no longer works. */}
          {!closedWhileWaiting && <CopyLinkButton />}
          <SoundToggle />
          <ConnectionBadge status={socket.status} />
        </div>
        {endedLive && youWon && <Confetti />}

        <p
          className={`rounded-md px-3 py-2 ${
            game.status === 'finished'
              ? 'bg-amber-500/15 font-semibold text-amber-300'
              : youAreInCheck(game, yourColor)
                ? 'bg-red-900/60 font-semibold text-red-200'
                : 'bg-stone-800'
          }`}
        >
          {closedWhileWaiting
            ? 'This game was closed before anyone joined.'
            : statusText(game, yourColor)}
        </p>

        {/* After "View board": under the result, Rematch and the New game form (the lobby's),
            so the next game starts from here without going through the lobby. */}
        {reviewing && (
          <>
            <div className="flex flex-wrap items-center gap-2">
              <RematchControls
                game={game}
                yourColor={yourColor}
                socket={socket}
                connectionEnded={connectionEnded}
              />
            </div>
            <CreateGameForm onAuthFailed={props.onAuthFailed} />
          </>
        )}

        {firstMoveLeft !== undefined && (
          <p className="text-sm text-amber-300">
            {game.turn === yourColor
              ? 'Make your first move'
              : `${cap(game.turn)} must make their first move`}{' '}
            within {Math.ceil(firstMoveLeft / 1000)} s, or{' '}
            {game.turn === yourColor ? 'you lose' : 'they lose'}.
          </p>
        )}

        {error && (
          <p role="alert" className="rounded-md bg-red-950 px-3 py-2 text-sm text-red-300">
            {toUserMessage(error, { context: 'action' })}
          </p>
        )}

        {game.status === 'active' && !connectionEnded && (
          <div className="space-y-2">
            <DrawControls game={game} yourColor={yourColor} socket={socket} />
            {/* While answering the opponent's draw offer, only Accept / Decline are shown;
                Resign comes back once the offer is answered (or a move ends it). */}
            {answeringDraw ? null : confirmResign ? (
              <div className="flex items-center gap-2">
                <span className="text-sm">Resign this game?</span>
                <button
                  type="button"
                  onClick={() => {
                    socket.resign();
                    setConfirmResign(false);
                  }}
                  className="rounded-md bg-red-700 px-3 py-1 text-sm font-semibold hover:bg-red-600"
                >
                  Yes, resign
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmResign(false)}
                  className="rounded-md border border-stone-600 px-3 py-1 text-sm hover:bg-stone-800"
                >
                  No
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setConfirmResign(true)}
                className="rounded-md border border-stone-600 px-3 py-1 text-sm hover:bg-stone-800"
              >
                Resign
              </button>
            )}
          </div>
        )}
      </div>
    </section>
  );
}

/** The position after a move, computed locally only to show it at once. */
function fenAfter(fen: string, from: string, to: string, promotion?: PromotionPiece) {
  try {
    const chess = new Chess(fen);
    chess.move({ from, to, ...(promotion && { promotion }) });
    return chess.fen();
  } catch {
    return undefined;
  }
}

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
