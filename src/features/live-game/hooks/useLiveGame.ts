/**
 * The live game's logic (GitHub issue #51), for LiveGame.tsx to show: the connection
 * (useGameSocket, with one request per click for draw offers and takebacks), the move shown before
 * the server confirms it, refused actions, clocks and countdowns, review after a bot game, sounds
 * and vibration.
 *
 * - **Shown before the server confirms:** a move appears at once and is replaced by the server's
 *   position, or dropped (GitHub issue #1) on a refusal, on a reconnect (the server's state then
 *   says whether it got the move), or after MOVE_ANSWER_TIMEOUT_MS without an answer ("Move not
 *   delivered", `undelivered`). Answers are ordered by the socket's event numbers, not clock time.
 * - **Connected:** the board and every action wait for the server's 'authenticated' (#141):
 *   `connected`; the header says "Connecting…" meanwhile.
 * - **The latest refused action** shows until the next state from the server (`error`).
 * - **After the end** the connection closes (4000). A game between people: "View board" opens the
 *   saved game in Past games (LiveGame.tsx; Quick-Chess/QuickChess_Backend#177). A bot game:
 *   "Review" closes the result panel and the moves can be stepped through here (`reviewing`,
 *   `replay`).
 * - **Away:** the opponent's countdown comes from the server; your own is counted here from when
 *   the connection dropped (the server's rule: 1 minute, #74).
 * - **A Play search** (Quick-Chess/QuickChess_Backend#242, frontend #202): `searching` while it
 *   waits for an opponent; `searchEnded` once it ended without one (4001: nobody in time; or
 *   lost: the server ends a search as soon as its page drops). Shown by Searching.tsx, never as
 *   "not live" (onGone).
 * - **Hints** (bot games, #128): asked on your turn, shown while the position is the one it was
 *   asked for (`hint`); waiting from the click until the hint or an error (`hintWaiting`).
 */
import { Chess } from 'chess.js';
import { useEffect, useState } from 'react';
import {
  clockMsLeft,
  clocksAt,
  hintToken,
  disconnectMsLeft,
  firstMoveMsLeft,
  useNow,
  useReplay,
  type Color,
  type GameView,
  type PromotionPiece,
} from '../../../entities/game/index.ts';
import { feedback } from '../../../shared/lib/feedback.ts';
import { isFinalStatus, type PlayerSocket } from '../socket/useGameSocket.ts';
import { useGameSounds } from './useGameSounds.ts';
import { useOneShotActions } from './useOneShotActions.ts';

/** A move shown on the board before the server confirms it (see `displayFen`). */
interface PendingMove {
  fen: string;
  /** Number of moves in the game when it was made. */
  base: number;
  /**
   * The game's takeback count then (bot games, #94): a takeback can bring the move count back to
   * `base`, and the old move must not come back with it (#173). Like the backend's move token.
   */
  takebacks: number;
  /** The socket's event number (#1) when it was sent: a later error or reconnect drops it. */
  seq: number;
  /** performance.now() when it was sent, for MOVE_ANSWER_TIMEOUT_MS. */
  sentAt: number;
}

/** A move with no answer for this long is dropped: "Move not delivered" (#1). */
export const MOVE_ANSWER_TIMEOUT_MS = 5_000;

/** The server's away rule: a player with no connection for this long loses (backend). */
const AWAY_LIMIT_MS = 60_000;
/**
 * In a game against the computer the limit is longer (backend BOT_ABANDON_TIMEOUT_MS, 5 minutes
 * by default; the catalogue doesn't say it), and the clock keeps running meanwhile.
 */
export const BOT_AWAY_LIMIT_MS = 5 * 60_000;

export interface LiveGameOptions {
  gameId: string;
  /**
   * The game's connection, opened by the page (GameSession.tsx): the same one a spectator
   * watched on, if they took the seat (backend #201).
   */
  socket: PlayerSocket;
  /**
   * The connection says the game isn't live, or isn't yours (4404 for both,
   * Quick-Chess/QuickChess_Backend#188): the page takes over. `whileAway`: the connection had
   * dropped and never came back before that (the game most likely ended while you were away, #131).
   */
  onGone(whileAway: boolean): void;
}

/** Being away from the game (useLiveGame): see backFromAway there. */
interface AwayRecord {
  fromPly: number;
  /** receivedAt of the last state when the connection came back. */
  returnedAt?: number;
  backPly?: number;
}

/** What to say after coming back to a bot game; undefined = nothing (any more). */
export interface BackFromAway {
  /** The computer's move made while you were away (SAN), if it moved. */
  botMove?: string;
}

function describeBackFromAway(
  away: AwayRecord | undefined,
  game: GameView,
  yourColor: Color,
  isBotGame: boolean,
  youAreAway: boolean,
): BackFromAway | undefined {
  if (!isBotGame || youAreAway || game.status !== 'active') return undefined;
  if (away?.backPly === undefined || game.moves.length < away.backPly) return undefined; // a takeback
  if (game.moves.slice(away.backPly).some((move) => move.color === yourColor)) return undefined;
  const botMove = game.moves
    .slice(away.fromPly, away.backPly)
    .filter((move) => move.color !== yourColor)
    .at(-1)?.san;
  return botMove ? { botMove } : {};
}

export function useLiveGame(options: LiveGameOptions) {
  const socket = useOneShotActions(options.socket);
  const { game, yourColor, receivedAt } = socket.snapshot;
  const opponentColor: Color = yourColor === 'white' ? 'black' : 'white';
  // A game against the computer (#60): the computer plays `bot.color`, you the other side.
  const { bot } = game;

  const { status, lostAt } = socket;
  const { onGone } = options;
  // A Play search still waiting for an opponent (backend #242).
  const isSearch = game.matchmaking && game.status === 'waiting';
  const searchEnded: 'expired' | 'lost' | 'closed' | undefined = !isSearch
    ? undefined
    : status === 'search-expired'
      ? 'expired'
      : status === 'not-found'
        ? 'lost'
        : isFinalStatus(status)
          ? 'closed'
          : undefined;
  const searching = isSearch && searchEnded === undefined;
  useEffect(() => {
    // A search that is gone was never a game: Searching.tsx says so instead of Past games.
    if (status === 'not-found' && !isSearch) onGone(lostAt !== undefined);
  }, [status, onGone, lostAt, isSearch]);
  // The game left server memory (4000) before anyone joined (e.g. the 4-hour cleanup). After a
  // finished game the result stays on screen instead (with "View board" and "Back to lobby").
  const closedWhileWaiting = status === 'ended' && game.status === 'waiting';
  // Ended for good (e.g. 4429 in the middle of a game): no moves or actions can be sent any
  // more, so the board and the buttons are locked instead of failing one by one.
  const connectionEnded = isFinalStatus(status);
  // Accepted by the server ('authenticated', #141): only then can moves and actions be sent.
  const connected = status === 'open';

  const [pending, setPending] = useState<PendingMove>();
  // The pending move that got no answer in time (#1): dropped, with a notice.
  const [undelivered, setUndelivered] = useState<PendingMove>();
  const [resultClosed, setResultClosed] = useState(false);

  // Did the game end while this page was open? Then: sound and (for the winner) confetti.
  // Opening an already finished game (e.g. from "Your recent games") stays quiet.
  const [openedStatus] = useState(game.status);
  const endedLive = openedStatus !== 'finished' && game.status === 'finished';
  const youWon = game.result?.winner === yourColor;

  useGameSounds(game, yourColor);

  const ticking = game.status === 'active';
  const now = useNow(ticking);

  // The latest refused action, until the next state from the server.
  const error = socket.error && socket.error.at > receivedAt ? socket.error : undefined;

  // A move is shown at once (as the board already shows it after a drag). It is replaced by the
  // server's position as soon as that has it. It is dropped (#1) by an error after it (a refusal
  // stays a refusal even after a newer state: socket.error, not `error`), by a reconnect (the
  // move was lost, or the server's new state has it), or by the timeout below. A state for
  // something else (presence, a spectator) doesn't drop it: the piece doesn't jump back.
  const pendingIsCurrent =
    pending !== undefined &&
    pending !== undelivered &&
    pending.base === game.moves.length &&
    pending.takebacks === game.takebacks &&
    (socket.error?.seq ?? 0) <= pending.seq &&
    socket.openSeq <= pending.seq;
  useEffect(() => {
    if (!pendingIsCurrent || !pending) return;
    const left = MOVE_ANSWER_TIMEOUT_MS - (performance.now() - pending.sentAt);
    const timer = setTimeout(() => setUndelivered(pending), Math.max(0, left));
    return () => clearTimeout(timer);
  }, [pendingIsCurrent, pending]);
  // "Move not delivered": until your next move, or until the game moves on.
  const moveNotDelivered =
    undelivered !== undefined &&
    undelivered === pending &&
    undelivered.base === game.moves.length &&
    game.status === 'active';
  const displayFen = pendingIsCurrent ? pending.fen : game.fen;

  const myTurn =
    game.status === 'active' &&
    game.turn === yourColor &&
    !pendingIsCurrent &&
    !connectionEnded &&
    connected;
  // The computer is thinking: its turn, or your move is on its way (its reply follows).
  const botThinking =
    bot !== null &&
    game.status === 'active' &&
    !connectionEnded &&
    (game.turn === bot.color || !!pendingIsCurrent);
  const last = game.moves.at(-1);

  // After a bot game, "Review" closes the result panel: then the moves can be stepped through
  // under the board, as in a past game's replay. (A game between people opens its saved game.)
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
    if (!connected) return; // the board is locked meanwhile (#141)
    if (fen) {
      setPending({
        fen,
        base: game.moves.length,
        takebacks: game.takebacks,
        seq: socket.currentSeq(),
        sentAt: performance.now(),
      });
    }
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

  // Back after being away in a bot game (#61, #131): the away rule, and the computer's move made
  // meanwhile, until your next move. `fromPly`: the moves when the connection dropped;
  // `backPly`: the moves in the first state after it came back (the server sends one at once).
  const [away, setAway] = useState<AwayRecord>();
  if (youAreAway && (away === undefined || away.returnedAt !== undefined)) {
    setAway({ fromPly: game.moves.length });
  } else if (!youAreAway && away !== undefined && away.returnedAt === undefined) {
    setAway({ ...away, returnedAt: receivedAt });
  } else if (
    away?.returnedAt !== undefined &&
    away.backPly === undefined &&
    receivedAt > away.returnedAt
  ) {
    setAway({ ...away, backPly: game.moves.length });
  }
  const backFromAway = describeBackFromAway(away, game, yourColor, bot !== null, youAreAway);

  // Takeback (bot games, #94): the game is on and you have a move to take back.
  const canTakeBack =
    bot !== null &&
    game.status === 'active' &&
    !connectionEnded &&
    connected &&
    game.moves.some((move) => move.color === yourColor) &&
    !socket.waitingFor.takeback;

  // Hints (#128). The server sends hintsLeft only in bot games; null (an older server) → no
  // hints. The count comes from the server (its game_state counts a hint before sending it).
  const hintsLeft = bot ? game.hintsLeft : null;
  // Shown while the position is the one it was asked for: a move of yours (even before the
  // server confirms it), a takeback or the end drops it.
  const hint =
    socket.hint &&
    bot &&
    game.status === 'active' &&
    !connectionEnded &&
    !pendingIsCurrent &&
    socket.hint.token === hintToken(game)
      ? socket.hint
      : undefined;
  // From the click until the server answers with the hint or an error (a lost connection ends
  // the wait too: the answer won't come).
  // By event number (#1), not clock time.
  const [hintAskedSeq, setHintAskedSeq] = useState<number>();
  if (hintAskedSeq !== undefined && socket.status !== 'open') setHintAskedSeq(undefined);
  const hintAnsweredSeq = Math.max(socket.hint?.seq ?? 0, socket.error?.seq ?? 0);
  const hintWaiting =
    hintAskedSeq !== undefined && hintAskedSeq >= hintAnsweredSeq && game.status === 'active';
  const canHint = myTurn && hintsLeft !== null && hintsLeft > 0 && !hintWaiting && !hint;
  function requestHint() {
    if (!canHint) return;
    setHintAskedSeq(socket.currentSeq());
    socket.requestHint();
  }
  // Hint refusals are shown next to the button; other refusals in the usual place.
  const isHintError = error?.code.startsWith('HINT_') ?? false;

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
    canTakeBack,
    yourColor,
    opponentColor,
    status,
    closedWhileWaiting,
    searching,
    searchEnded,
    receivedAt,
    connectionEnded,
    connected,
    moveNotDelivered,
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
    error: isHintError ? undefined : error,
    hintError: isHintError ? error : undefined,
    hintsLeft,
    hint,
    hintWaiting,
    canHint,
    requestHint,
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
