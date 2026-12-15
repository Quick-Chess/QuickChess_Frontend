/**
 * The live connection to one game, over the backend's WebSocket (/ws; see api/backendUrl.ts).
 *
 * Each browser tab opens its OWN connection. The server groups connections by game id into a
 * "room" and pushes every change to everyone in it:
 *
 *   connect (the browser sends the session cookie) → 'authenticated' → send enter_game(gameId)
 *        → 'game_state' now, and again on every change (opponent joined, moves, the end)
 *        → 'opponent_presence' when the opponent connects or disconnects
 *
 * If the connection drops (server restart, network), it reconnects after 1 s, 2 s, 4 s … up to
 * 10 s and sends enter_game again; the server sends the full current state again.
 * Close code 4401 (no session, or it was rejected) stops retrying and calls onAuthFailed.
 * Close code 4409 (the access token has expired) renews the session, then reconnects.
 *
 * During an active game, hiding the page (another tab or app) closes the connection on purpose
 * and showing it again reconnects: being away for 1 minute loses (see onVisibilityChange).
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import { socketUrl } from '../api/backendUrl.ts';
import { isSessionRejected, renewSession } from '../api/http.ts';
import {
  CLOSE_CODES,
  type ClientMessage,
  type Color,
  type GameView,
  type PromotionPiece,
  type ServerMessage,
} from '../api/types.ts';

export type ConnectionStatus = 'connecting' | 'open' | 'reconnecting';

export interface GameSnapshot {
  game: GameView;
  yourColor: Color;
  /** performance.now() when this state arrived; clocks count down from here. */
  receivedAt: number;
}

export interface SocketError {
  code: string;
  message: string;
  /** performance.now() when it arrived (to tell newer errors from older ones). */
  at: number;
}

export interface GameSocket {
  status: ConnectionStatus;
  snapshot: GameSnapshot;
  /** Undefined until the server says; then whether the opponent has the game open. */
  opponentConnected?: boolean;
  /** The last action the server refused (illegal move, not your turn, …). */
  error?: SocketError;
  move(from: string, to: string, promotion?: PromotionPiece): void;
  resign(): void;
  offerDraw(): void;
  acceptDraw(): void;
  declineDraw(): void;
  offerRematch(): void;
  acceptRematch(): void;
  declineRematch(): void;
}

const MAX_RETRY_DELAY_MS = 10_000;

export function useGameSocket(options: {
  gameId: string;
  /** The state from the HTTP join, shown until the first message arrives. */
  initial: GameSnapshot;
  onAuthFailed(): void;
}): GameSocket {
  const { gameId, onAuthFailed } = options;
  const [status, setStatus] = useState<ConnectionStatus>('connecting');
  const [snapshot, setSnapshot] = useState<GameSnapshot>(options.initial);
  const [opponentConnected, setOpponentConnected] = useState<boolean>();
  const [error, setError] = useState<SocketError>();
  const socketRef = useRef<WebSocket | null>(null);

  // Kept in a ref so a new callback identity doesn't reconnect.
  const onAuthFailedRef = useRef(onAuthFailed);
  useEffect(() => {
    onAuthFailedRef.current = onAuthFailed;
  });

  // Whether the game is being played (the hidden-page rule below applies only then).
  const activeRef = useRef(options.initial.game.status === 'active');
  useEffect(() => {
    activeRef.current = snapshot.game.status === 'active';
  });

  useEffect(() => {
    let disposed = false;
    let retryDelayMs = 1_000;
    let retryTimer: ReturnType<typeof setTimeout> | undefined;
    // True while the page is hidden during an active game and the connection is closed on
    // purpose (see onVisibilityChange).
    let away = false;

    function connect() {
      const socket = new WebSocket(socketUrl());
      socketRef.current = socket;

      // The browser sends the session cookie with the connection request; the server checks
      // it and answers 'authenticated' (below) or closes with 4401.
      socket.addEventListener('message', (event) => {
        let parsed: unknown;
        try {
          parsed = JSON.parse(String(event.data));
        } catch (err) {
          console.warn('Ignoring malformed socket message', err);
          return;
        }
        if (
          !parsed ||
          typeof parsed !== 'object' ||
          typeof (parsed as { type?: unknown }).type !== 'string'
        ) {
          return;
        }
        const message = parsed as ServerMessage;
        switch (message.type) {
          case 'authenticated':
            retryDelayMs = 1_000;
            setStatus('open');
            socket.send(JSON.stringify({ type: 'enter_game', gameId } satisfies ClientMessage));
            break;
          case 'game_state':
            setSnapshot({
              game: message.game,
              yourColor: message.yourColor,
              receivedAt: performance.now(),
            });
            break;
          case 'opponent_presence':
            setOpponentConnected(message.connected);
            break;
          case 'error':
            setError({ code: message.code, message: message.message, at: performance.now() });
            break;
          default:
            break;
        }
      });

      socket.addEventListener('close', (event) => {
        if (socketRef.current === socket) socketRef.current = null;
        if (disposed) return;
        if (event.code === CLOSE_CODES.AUTH_FAILED) {
          onAuthFailedRef.current();
          return;
        }
        setStatus('reconnecting');
        if (event.code === CLOSE_CODES.TOKEN_EXPIRED) {
          renewSession().then(reconnectLater, (error: unknown) => {
            if (disposed) return;
            if (isSessionRejected(error)) onAuthFailedRef.current();
            else reconnectLater(); // e.g. the server can't be reached
          });
          return;
        }
        if (away) {
          setOpponentConnected(undefined);
          return; // closed on purpose; reconnects when the page is visible again
        }
        setOpponentConnected(undefined);
        reconnectLater();
      });
    }

    function reconnectLater() {
      if (disposed || away || socketRef.current) return; // left, or already connecting again
      clearTimeout(retryTimer);
      retryTimer = setTimeout(connect, retryDelayMs);
      retryDelayMs = Math.min(retryDelayMs * 2, MAX_RETRY_DELAY_MS);
    }

    /**
     * Leaving the game for another tab or app (the page becomes hidden; on phones also when the
     * app is minimised) during an active game counts as being away: the connection is closed,
     * so the server starts the 1-minute reconnect countdown and the opponent sees it. Coming
     * back (visible again) reconnects at once. Not before or after the game: while waiting you
     * may need another app to share the link, and after it the rematch offer must stay open.
     */
    function onVisibilityChange() {
      if (document.visibilityState === 'hidden') {
        if (!activeRef.current || away) return;
        away = true;
        clearTimeout(retryTimer);
        socketRef.current?.close(1000, 'page hidden');
      } else if (away) {
        away = false;
        retryDelayMs = 1_000;
        clearTimeout(retryTimer);
        connect();
      }
    }
    document.addEventListener('visibilitychange', onVisibilityChange);

    connect();
    return () => {
      disposed = true;
      document.removeEventListener('visibilitychange', onVisibilityChange);
      clearTimeout(retryTimer);
      socketRef.current?.close();
      socketRef.current = null;
    };
  }, [gameId]);

  const send = useCallback((message: ClientMessage) => {
    const socket = socketRef.current;
    if (socket?.readyState === WebSocket.OPEN) {
      socket.send(JSON.stringify(message));
    } else {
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
    move: (from, to, promotion) =>
      send({ type: 'move', gameId, from, to, ...(promotion && { promotion }) }),
    resign: () => send({ type: 'resign', gameId }),
    offerDraw: () => send({ type: 'offer_draw', gameId }),
    acceptDraw: () => send({ type: 'accept_draw', gameId }),
    declineDraw: () => send({ type: 'decline_draw', gameId }),
    offerRematch: () => send({ type: 'offer_rematch', gameId }),
    acceptRematch: () => send({ type: 'accept_rematch', gameId }),
    declineRematch: () => send({ type: 'decline_rematch', gameId }),
  };
}
