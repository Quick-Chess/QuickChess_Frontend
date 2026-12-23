/**
 * The live game's logic (GitHub issue #51), for LiveGame.tsx to show: the connection
 * (useGameSocket, with one request per click for draw and rematch offers), the move shown before
 * the server confirms it, refused actions, clocks and countdowns, review after the end, sounds and
 * vibration, and the rematch's navigation.
 *
 * - **Shown before the server confirms:** a move appears at once and is replaced by the server's
 *   position, or dropped on a refusal (`displayFen`).
 * - **The latest refused action** shows until the next state from the server (`error`).
 * - **After the end**, "View board" closes the result panel; the moves can then be stepped through
 *   (`reviewing`, `replay`).
 * - **Away:** the opponent's countdown comes from the server; your own is counted here from when
 *   the connection dropped (the server's rule: 1 minute, #74).
 */
import { Chess } from 'chess.js';
import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router';
import {
  clockMsLeft,
  clocksAt,
  disconnectMsLeft,
  firstMoveMsLeft,
  useNow,
  useReplay,
  type Color,
  type PromotionPiece,
} from '../../../entities/game/index.ts';
import { feedback } from '../../../shared/lib/feedback.ts';
import type { SignOutReason } from '../../auth/index.ts';
import { isFinalStatus, useGameSocket, type GameSnapshot } from '../socket/useGameSocket.ts';
import { useGameSounds } from './useGameSounds.ts';
import { useOneShotActions } from './useOneShotActions.ts';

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
/**
 * In a game against the computer the limit is longer (backend BOT_ABANDON_TIMEOUT_MS, 5 minutes
 * by default; the catalogue doesn't say it), and the clock keeps running meanwhile.
 */
export const BOT_AWAY_LIMIT_MS = 5 * 60_000;
/** A draw offered within this many plies (5 moves) of a declined one is declined at once. */
export const BOT_DRAW_REPEAT_PLIES = 10;

export interface LiveGameOptions {
  gameId: string;
  initial: GameSnapshot;
  onAuthFailed(reason?: SignOutReason): void;
  /** The connection says the game isn't live (4404) or isn't yours (4403): the page takes over. */
  onGone(reason: 'not-found' | 'forbidden'): void;
}

export function useLiveGame(options: LiveGameOptions) {
  const socket = useOneShotActions(useGameSocket(options));
  const { game, yourColor, receivedAt } = socket.snapshot;
  const opponentColor: Color = yourColor === 'white' ? 'black' : 'white';
  // A game against the computer (#60): the computer plays `bot.color`, you the other side.
  const { bot } = game;

  const { status } = socket;
  const { onGone } = options;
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
  // The computer is thinking: its turn, or your move is on its way (its reply follows).
  const botThinking =
    bot !== null &&
    game.status === 'active' &&
    !connectionEnded &&
    (game.turn === bot.color || !!pendingIsCurrent);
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

  // Disconnects: the opponent's countdown to come back (or lose). The computer is never away.
  const opponentAwayLeft = bot ? undefined : disconnectMsLeft(game, opponentColor, receivedAt, now);
  const youAreAway = game.status === 'active' && socket.status === 'reconnecting';
  // Your own countdown while away (#74): the server stops sending while you're disconnected,
  // so it is counted here from when the connection dropped (the server's rule: 1 minute).
  const awayLimitMs = bot ? BOT_AWAY_LIMIT_MS : AWAY_LIMIT_MS;
  const youAwayLeft =
    youAreAway && socket.lostAt !== undefined
      ? Math.min(awayLimitMs, Math.max(0, awayLimitMs - (now - socket.lostAt)))
      : undefined;

  // Back after being away in a bot game: say what the away rule is (until the next move).
  const [wasAway, setWasAway] = useState(false);
  const [backAtPly, setBackAtPly] = useState<number>();
  if (youAreAway !== wasAway) {
    setWasAway(youAreAway);
    if (!youAreAway && bot && game.status === 'active') setBackAtPly(game.moves.length);
  }
  const backFromAway = backAtPly !== undefined && backAtPly === game.moves.length && !youAreAway;

  // Draw offers to the computer: it answers itself. One it declined blocks offers for 5 moves
  // (the server would decline at once). A declined offer = yours gone, the game still on.
  const [lastOffer, setLastOffer] = useState(game.drawOffer);
  const [declinedAtPly, setDeclinedAtPly] = useState<number>();
  if (game.drawOffer !== lastOffer) {
    setLastOffer(game.drawOffer);
    if (bot && lastOffer === yourColor && game.drawOffer === null && game.status === 'active') {
      setDeclinedAtPly(game.moves.length);
    }
  }
  const drawBlockedPlies =
    declinedAtPly === undefined
      ? 0
      : Math.max(0, declinedAtPly + BOT_DRAW_REPEAT_PLIES - game.moves.length);
  const drawDeclinedNow = declinedAtPly !== undefined && declinedAtPly === game.moves.length;

  // Takeback (bot games, #94): the game is on and you have a move to take back.
  const canTakeBack =
    bot !== null &&
    game.status === 'active' &&
    !connectionEnded &&
    game.moves.some((move) => move.color === yourColor) &&
    !socket.waitingFor.takeback;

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

  return {
    socket,
    game,
    bot,
    botThinking,
    awayLimitMs,
    backFromAway,
    drawBlockedPlies,
    drawDeclinedNow,
    canTakeBack,
    yourColor,
    opponentColor,
    status,
    closedWhileWaiting,
    connectionEnded,
    endedLive,
    youWon,
    reviewing,
    replay,
    resultClosed,
    closeResult: () => setResultClosed(true),
    clockOf,
    displayFen,
    myTurn,
    lastMove: last && { from: last.from, to: last.to },
    onMove,
    firstMoveLeft,
    opponentAwayLeft,
    youAreAway,
    youAwayLeft,
    answeringDraw,
    error,
    showActions,
  };
}

export type LiveGameState = ReturnType<typeof useLiveGame>;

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
