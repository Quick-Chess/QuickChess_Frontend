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
import type { SignOutReason } from '../../session/session.ts';
import { feedback } from '../../shared/lib/feedback.ts';
import { isFinalStatus, useGameSocket, type GameSnapshot } from '../useGameSocket.ts';
import { DrawControls, RematchControls } from './GameControls.tsx';
import {
  ConnectionBadge,
  CopyLinkButton,
  SoundToggle,
  VibrationToggle,
} from './GameHeaderButtons.tsx';
import { GameOverPanel } from './GameOverPanel.tsx';
import { LeaveGameGuard } from './LeaveGameGuard.tsx';
import { PlayerBar } from './PlayerBar.tsx';
import { useGameSounds } from './useGameSounds.ts';
import { useOneShotActions } from './useOneShotActions.ts';
import { type Color, type PromotionPiece } from '../../entities/game/index.ts';
import { toUserMessage } from '../../shared/lib/errors.ts';
import { Alert, AlertDialog, Button } from '../../shared/ui/index.ts';

/** A move shown on the board before the server confirms it (see `displayFen`). */
interface PendingMove {
  fen: string;
  /** Number of moves in the game when it was made. */
  base: number;
  /** performance.now() when it was sent. */
  at: number;
}

/** The server's away rule: a player with no connection for this long loses (backend). */
const AWAY_LIMIT_MS = 60_000;

export function LiveGame(props: {
  gameId: string;
  initial: GameSnapshot;
  onAuthFailed(reason?: SignOutReason): void;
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
  // Your own countdown while away (#74): the server stops sending while you're disconnected,
  // so it is counted here from when the connection dropped (the server's rule: 1 minute).
  const youAwayLeft =
    youAreAway && socket.lostAt !== undefined
      ? Math.min(AWAY_LIMIT_MS, Math.max(0, AWAY_LIMIT_MS - (now - socket.lostAt)))
      : undefined;

  // The opponent offered a draw and it's waiting for your answer.
  const answeringDraw = game.drawOffer === opponentColor;

  // A refused action (illegal move, not your turn): an error buzz (#73).
  const refusedAt = socket.error?.at;
  useEffect(() => {
    if (refusedAt !== undefined) feedback.refused();
  }, [refusedAt]);

  const opponentAway = opponentAwayLeft !== undefined;
  useEffect(() => {
    if (opponentAway) feedback.attention();
  }, [opponentAway]);

  const showActions = game.status === 'active' && !connectionEnded;

  return (
    // Phones: the board fills the width, the actions sit in a bar at the bottom (thumb reach);
    // wider screens and phones turned sideways: the side panel next to the board (#67).
    <section
      className={`grid gap-4 sm:gap-6 md:grid-cols-[minmax(0,560px)_minmax(0,1fr)] short-landscape:grid-cols-[auto_minmax(0,1fr)] ${
        showActions ? 'pb-24 md:pb-0 short-landscape:pb-0' : ''
      }`}
    >
      {/* Leaving asks first while there is something to lose: a waiting game is cancelled, an
          active one is lost after 1 minute away (#74). A closed game asks nothing. */}
      <LeaveGameGuard
        gameId={props.gameId}
        waiting={game.status === 'waiting' && !closedWhileWaiting}
        active={game.status === 'active' && !connectionEnded}
      />
      {/* ── Board ─────────────────────────────────────────────────────── */}
      {/* Sideways phones: the board column as wide as the height allows (bars included). */}
      <div className="space-y-3 short-landscape:w-[calc(100dvh-9rem)] short-landscape:min-w-56">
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
          <Alert tone="warning">
            {`${cap(opponentColor)} disconnected. Waiting for them to reconnect… (${Math.ceil(
              opponentAwayLeft / 1000,
            )} s)`}
          </Alert>
        )}
        {youAreAway && (
          <Alert tone="danger">
            Connection lost. Reconnecting… If you're not back within 1 minute, you lose.
            {youAwayLeft !== undefined && ` (${Math.ceil(youAwayLeft / 1000)} s left)`}
          </Alert>
        )}
        {status === 'limited' && (
          <Alert tone="danger">
            Too many actions or open tabs. Wait a moment and reload the page.
            {/* The server's 1-minute away rule runs once no tab of yours has the game open. */}
            {game.status === 'active' &&
              " If no other tab has this game open, you lose unless you're back within 1 minute."}
          </Alert>
        )}
        {status === 'outdated' && (
          <Alert tone="danger">
            This version of the app is too old. Update it to keep playing.
          </Alert>
        )}
        {closedWhileWaiting && (
          <Alert tone="neutral" announce="urgent">
            This game was closed.{' '}
            <Link to="/lobby" className="text-accent-strong underline">
              Start a new one from the lobby
            </Link>
            .
          </Alert>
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
          <VibrationToggle />
          <ConnectionBadge status={socket.status} />
        </div>
        {endedLive && youWon && <Confetti />}

        {/* The status line changes on every move: shown, not announced (the board and the
            notices above are). */}
        <Alert
          announce={false}
          small={false}
          tone={
            game.status === 'finished'
              ? 'warning'
              : youAreInCheck(game, yourColor)
                ? 'danger'
                : 'neutral'
          }
        >
          {closedWhileWaiting
            ? 'This game was closed before anyone joined.'
            : statusText(game, yourColor)}
        </Alert>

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

        {error && <Alert tone="error">{toUserMessage(error, { context: 'action' })}</Alert>}

        {showActions && (
          <div
            role="toolbar"
            aria-label="Game actions"
            className="fixed inset-x-0 bottom-0 z-30 flex flex-wrap items-center justify-center gap-2 border-t border-line bg-canvas/95 px-3 pt-3 pb-[calc(env(safe-area-inset-bottom)+0.75rem)] backdrop-blur md:static md:z-auto md:block md:space-y-2 md:border-0 md:bg-transparent md:p-0 md:backdrop-blur-none short-landscape:static short-landscape:block short-landscape:space-y-2 short-landscape:border-0 short-landscape:bg-transparent short-landscape:p-0"
          >
            <DrawControls game={game} yourColor={yourColor} socket={socket} />
            {/* While answering the opponent's draw offer, only Accept / Decline are shown;
                Resign comes back once the offer is answered (or a move ends it). */}
            {!answeringDraw && (
              <Button size="sm" onClick={() => setConfirmResign(true)}>
                Resign
              </Button>
            )}
            <AlertDialog
              open={confirmResign && !answeringDraw}
              title="Resign this game?"
              description="Your opponent wins. This can't be undone."
              cancelLabel="No"
              confirmLabel="Yes, resign"
              onClose={() => setConfirmResign(false)}
              onConfirm={() => {
                socket.resign();
                setConfirmResign(false);
              }}
            />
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
