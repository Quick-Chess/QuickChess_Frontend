/**
 * The live connection to one game, as React state: a GameSocketClient (GameSocketClient.ts, where
 * the connection's rules live: reconnects, close codes, the hidden-page rule, message checks)
 * whose events become `status`, `snapshot`, `opponentConnected`, `playersConnected`,
 * `spectators`, `error` and `lostAt`.
 *
 * The same connection serves a player and a spectator of a public game (backend #201): the
 * snapshot's `yourColor` is null while watching, and becomes a colour when the spectator takes
 * the empty seat (no reconnect). `asPlayerSocket` narrows it for the player's view.
 *
 * **Order of events** (GitHub issue #1): every state, error, hint and accepted connection gets the
 * next number of a counter (`seq`). The page compares these numbers, never clock times, to tell
 * whether an answer came after an action: `performance.now()` is coarse in some browsers (down
 * to 100 ms steps), so two events can have the same time. `currentSeq()` is the latest number.
 *
 * Each browser tab opens its OWN connection; the server keeps one per user per game, so opening
 * the game in another tab or device takes it over (status 'opened-elsewhere', backend #220). The Android app connects exactly like the website:
 * its page runs on https://chess.quadtekk.in, the API's site, so the WebView sends the cookie too
 * (GitHub issue #136).
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  type ClientMessage,
  type Color,
  type GameView,
  type PromotionPiece,
} from '../../../entities/game/index.ts';
import { socketUrl } from '../../../shared/api/index.ts';
import { onAppActiveChange } from '../../../shared/native/index.ts';
import type { SignOutReason } from '../../auth/index.ts';
import {
  GameSocketClient,
  type ConnectionStatus,
  type HintEvent,
  type PlayersPresence,
  type SocketOffer,
} from './GameSocketClient.ts';

export type { SocketOffer } from './GameSocketClient.ts';

export { isFinalStatus, type ConnectionStatus, type FinalStatus } from './GameSocketClient.ts';

export interface GameSnapshot {
  game: GameView;
  /** Your side; null while watching (a spectator of a public game, backend #201). */
  yourColor: Color | null;
  /** performance.now() when this state arrived; clocks count down from here. */
  receivedAt: number;
  /** Its place in the order of events (#1); 0 or absent for the page's state from HTTP. */
  seq?: number;
}

/** A player's snapshot: always a colour. */
export interface PlayerSnapshot extends GameSnapshot {
  yourColor: Color;
}

export interface SocketError {
  code: string;
  message: string;
  /** The server's details, e.g. { retryable } on HINT_NOT_AVAILABLE. */
  details?: unknown;
  /** performance.now() when it arrived. */
  at: number;
  /** Its place in the order of events (#1): compare this, not `at`, with an action's. */
  seq: number;
}

/** Your latest hint (bot games, #128). */
export interface SocketHint extends HintEvent {
  /** performance.now() when it arrived. */
  at: number;
  /** Its place in the order of events (#1). */
  seq: number;
}

export interface GameSocket {
  status: ConnectionStatus;
  /**
   * The latest state. Undefined only when the page opened without one (watching a waiting game
   * from its preview) and the server hasn't sent it yet.
   */
  snapshot?: GameSnapshot;
  /** Undefined until the server says; then whether the opponent has the game open. */
  opponentConnected?: boolean;
  /**
   * Undefined until the server says (backend #220; older servers never do); then which players
   * have the game open. Spectators get it too.
   */
  playersConnected?: PlayersPresence;
  /**
   * After the result (backend #221): whether the finished game was saved, i.e. is in your past
   * games. Undefined until the server says (older servers never do).
   */
  saved?: boolean;
  /**
   * You aren't in the game yet (backend #222): the server's offer, until you answer it (join or
   * watch) and the game's state arrives. Undefined for a player or spectator.
   */
  offer?: SocketOffer;
  /** How many watch the game now (backend #201): from the latest state or count message. */
  spectators: number;
  /** The last action the server refused (illegal move, not your turn, …). */
  error?: SocketError;
  /**
   * performance.now() when the connection was lost, while it is being re-established (the
   * server's away countdown runs from about then, #74); undefined while connected.
   */
  lostAt?: number;
  /** The latest hint; useLiveGame shows it only while its `token` is the game's. */
  hint?: SocketHint;
  /**
   * The event number (#1) of the latest 'authenticated': a move made before it (on an earlier
   * connection) can't still be on its way. 0 until the first.
   */
  openSeq: number;
  /** The latest event number (#1), to remember with an action. */
  currentSeq(): number;
  move(from: string, to: string, promotion?: PromotionPiece): void;
  resign(): void;
  offerDraw(): void;
  acceptDraw(): void;
  declineDraw(): void;
  /** Bot games only (#94): on your turn, take back the bot's last move and yours. */
  takeback(): void;
  /** Bot games only (#128): ask for a hint (answered with `hint` or an error). */
  requestHint(): void;
  /** Take the empty seat (backend #222): after a 'join' offer, or while watching a waiting game. */
  join(): void;
  /** Watch the game (backend #222), after the offer. */
  watch(): void;
}

/** The socket of a player (`yourColor` set), for the player's view; undefined while watching. */
export type PlayerSocket = Omit<GameSocket, 'snapshot'> & { snapshot: PlayerSnapshot };

export function asPlayerSocket(socket: GameSocket): PlayerSocket | undefined {
  const { snapshot } = socket;
  if (!snapshot || snapshot.yourColor === null) return undefined;
  return { ...socket, snapshot: { ...snapshot, yourColor: snapshot.yourColor } };
}

export function useGameSocket(options: {
  gameId: string;
  /**
   * The state from the HTTP join or read, shown until the first message arrives. None when
   * watching a waiting game from its preview: the server's first state is waited for.
   */
  initial?: GameSnapshot;
  /** The session is gone: log in again. `reason` says when another device took over. */
  onAuthFailed(reason?: SignOutReason): void;
}): GameSocket {
  const { gameId, onAuthFailed } = options;
  const [status, setStatus] = useState<ConnectionStatus>('connecting');
  const [snapshot, setSnapshot] = useState<GameSnapshot | undefined>(options.initial);
  const [opponentConnected, setOpponentConnected] = useState<boolean>();
  const [playersConnected, setPlayersConnected] = useState<PlayersPresence>();
  const [saved, setSaved] = useState<boolean>();
  const [offer, setOffer] = useState<SocketOffer>();
  const [spectators, setSpectators] = useState(options.initial?.game.spectators ?? 0);
  const [error, setError] = useState<SocketError>();
  const [lostAt, setLostAt] = useState<number>();
  const [hint, setHint] = useState<SocketHint>();
  const [openSeq, setOpenSeq] = useState(0);
  // The order of events (#1): each state, error, hint and 'authenticated' takes the next number.
  const seqRef = useRef(0);
  const nextSeq = () => ++seqRef.current;
  const clientRef = useRef<GameSocketClient | null>(null);

  // Kept in a ref so a new callback identity doesn't reconnect.
  const onAuthFailedRef = useRef(onAuthFailed);
  useEffect(() => {
    onAuthFailedRef.current = onAuthFailed;
  });

  // Whether you play a game being played: the hidden-page rule applies only then (a spectator
  // has no away rule to start).
  const isPlaying = (s: GameSnapshot | undefined) =>
    s?.game.status === 'active' && s.yourColor !== null;
  const activeRef = useRef(isPlaying(options.initial));
  useEffect(() => {
    activeRef.current = isPlaying(snapshot);
  });

  useEffect(() => {
    const client = new GameSocketClient({
      url: socketUrl(gameId),
      isActive: () => activeRef.current,
      watchVisibility: onAppActiveChange,
    });
    clientRef.current = client;
    client.on('status', (next) => {
      setStatus(next);
      if (next === 'open') {
        setLostAt(undefined);
        setOpenSeq(nextSeq());
      }
      // The first drop of this outage: the server's away countdown runs from about then.
      if (next === 'reconnecting') setLostAt((before) => before ?? performance.now());
    });
    client.on('state', ({ game, yourColor }) => {
      setOffer(undefined); // in the game now: the offer was answered
      setSnapshot({ game, yourColor, receivedAt: performance.now(), seq: nextSeq() });
      setSpectators(game.spectators);
    });
    client.on('presence', setOpponentConnected);
    client.on('players', setPlayersConnected);
    client.on('saved', setSaved);
    client.on('offer', setOffer);
    client.on('spectators', setSpectators);
    client.on('error', (refused) =>
      setError({ ...refused, at: performance.now(), seq: nextSeq() }),
    );
    client.on('hint', (answer) => setHint({ ...answer, at: performance.now(), seq: nextSeq() }));
    client.on('authFailed', (reason) => onAuthFailedRef.current(reason));
    client.start();
    return () => {
      client.close();
      if (clientRef.current === client) clientRef.current = null;
    };
  }, [gameId]);

  const send = useCallback((message: ClientMessage) => {
    const result = clientRef.current?.send(message) ?? 'not-connected';
    if (result === 'ended') {
      // Ended for good (e.g. 4429): nothing will reconnect, so don't say it will.
      setError({
        code: 'CONNECTION_ENDED',
        message: 'The connection to this game has ended. Reload the page.',
        at: performance.now(),
        seq: nextSeq(),
      });
    } else if (result === 'not-connected') {
      setError({
        code: 'NOT_CONNECTED',
        message: 'Not connected to the server. Reconnecting…',
        at: performance.now(),
        seq: nextSeq(),
      });
    }
  }, []);

  return {
    status,
    snapshot,
    opponentConnected,
    playersConnected,
    saved,
    offer,
    spectators,
    error,
    lostAt,
    hint,
    openSeq,
    currentSeq: () => seqRef.current,
    move: (from, to, promotion) =>
      send({ type: 'move', from, to, ...(promotion && { promotion }) }),
    resign: () => send({ type: 'resign' }),
    offerDraw: () => send({ type: 'offer_draw' }),
    acceptDraw: () => send({ type: 'accept_draw' }),
    declineDraw: () => send({ type: 'decline_draw' }),
    takeback: () => send({ type: 'takeback' }),
    requestHint: () => send({ type: 'request_hint' }),
    join: () => send({ type: 'join' }),
    watch: () => send({ type: 'watch' }),
  };
}
