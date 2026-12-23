/**
 * The live connection to one game, as React state: a GameSocketClient (GameSocketClient.ts, where
 * the connection's rules live: reconnects, close codes, the hidden-page rule, message checks)
 * whose events become `status`, `snapshot`, `opponentConnected`, `error` and `lostAt`.
 *
 * Each browser tab opens its OWN connection. The Android app connects exactly like the website:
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
import { apiClient, socketUrl } from '../../../shared/api/index.ts';
import { onAppActiveChange } from '../../../shared/native/index.ts';
import type { SignOutReason } from '../../auth/index.ts';
import { GameSocketClient, type ConnectionStatus, type HintEvent } from './GameSocketClient.ts';

export { isFinalStatus, type ConnectionStatus, type FinalStatus } from './GameSocketClient.ts';

export interface GameSnapshot {
  game: GameView;
  yourColor: Color;
  /** performance.now() when this state arrived; clocks count down from here. */
  receivedAt: number;
}

export interface SocketError {
  code: string;
  message: string;
  /** The server's details, e.g. { retryable } on HINT_NOT_AVAILABLE. */
  details?: unknown;
  /** performance.now() when it arrived (to tell newer errors from older ones). */
  at: number;
}

/** Your latest hint (bot games, #128). */
export interface SocketHint extends HintEvent {
  /** performance.now() when it arrived. */
  at: number;
}

export interface GameSocket {
  status: ConnectionStatus;
  snapshot: GameSnapshot;
  /** Undefined until the server says; then whether the opponent has the game open. */
  opponentConnected?: boolean;
  /** The last action the server refused (illegal move, not your turn, …). */
  error?: SocketError;
  /**
   * performance.now() when the connection was lost, while it is being re-established (the
   * server's away countdown runs from about then, #74); undefined while connected.
   */
  lostAt?: number;
  /** The latest hint; useLiveGame shows it only while its `token` is the game's. */
  hint?: SocketHint;
  move(from: string, to: string, promotion?: PromotionPiece): void;
  resign(): void;
  offerDraw(): void;
  acceptDraw(): void;
  declineDraw(): void;
  offerRematch(): void;
  acceptRematch(): void;
  declineRematch(): void;
  /** Bot games only (#94): on your turn, take back the bot's last move and yours. */
  takeback(): void;
  /** Bot games only (#128): ask for a hint (answered with `hint` or an error). */
  requestHint(): void;
}

export function useGameSocket(options: {
  gameId: string;
  /** The state from the HTTP join, shown until the first message arrives. */
  initial: GameSnapshot;
  /** The session is gone: log in again. `reason` says when another device took over. */
  onAuthFailed(reason?: SignOutReason): void;
}): GameSocket {
  const { gameId, onAuthFailed } = options;
  const [status, setStatus] = useState<ConnectionStatus>('connecting');
  const [snapshot, setSnapshot] = useState<GameSnapshot>(options.initial);
  const [opponentConnected, setOpponentConnected] = useState<boolean>();
  const [error, setError] = useState<SocketError>();
  const [lostAt, setLostAt] = useState<number>();
  const [hint, setHint] = useState<SocketHint>();
  const clientRef = useRef<GameSocketClient | null>(null);

  // Kept in a ref so a new callback identity doesn't reconnect.
  const onAuthFailedRef = useRef(onAuthFailed);
  useEffect(() => {
    onAuthFailedRef.current = onAuthFailed;
  });

  // Whether the game is being played (the hidden-page rule applies only then).
  const activeRef = useRef(options.initial.game.status === 'active');
  useEffect(() => {
    activeRef.current = snapshot.game.status === 'active';
  });

  useEffect(() => {
    const client = new GameSocketClient({
      url: socketUrl(gameId),
      renewSession: () => apiClient.renewSession(),
      isActive: () => activeRef.current,
      watchVisibility: onAppActiveChange,
    });
    clientRef.current = client;
    client.on('status', (next) => {
      setStatus(next);
      if (next === 'open') setLostAt(undefined);
      // The first drop of this outage: the server's away countdown runs from about then.
      if (next === 'reconnecting') setLostAt((before) => before ?? performance.now());
    });
    client.on('state', ({ game, yourColor }) =>
      setSnapshot({ game, yourColor, receivedAt: performance.now() }),
    );
    client.on('presence', setOpponentConnected);
    client.on('error', (refused) => setError({ ...refused, at: performance.now() }));
    client.on('hint', (answer) => setHint({ ...answer, at: performance.now() }));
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
      });
    } else if (result === 'not-connected') {
      setError({
        code: 'NOT_CONNECTED',
        message: 'Not connected to the server. Reconnecting…',
        at: performance.now(),
      });
    }
  }, []);

  return {
    status,
    snapshot,
    opponentConnected,
    error,
    lostAt,
    hint,
    move: (from, to, promotion) =>
      send({ type: 'move', from, to, ...(promotion && { promotion }) }),
    resign: () => send({ type: 'resign' }),
    offerDraw: () => send({ type: 'offer_draw' }),
    acceptDraw: () => send({ type: 'accept_draw' }),
    declineDraw: () => send({ type: 'decline_draw' }),
    offerRematch: () => send({ type: 'offer_rematch' }),
    acceptRematch: () => send({ type: 'accept_rematch' }),
    declineRematch: () => send({ type: 'decline_rematch' }),
    takeback: () => send({ type: 'takeback' }),
    requestHint: () => send({ type: 'request_hint' }),
  };
}
