/**
 * The live connection to one game, over the backend's WebSocket (see api/backendUrl.ts).
 *
 * One connection = your seat in one game (backend issue #86): it is opened at
 * /ws/games/<gameId>, and every action goes to that game. Each browser tab opens its OWN
 * connection. Nothing needs to be sent to start:
 *
 *   connect (the browser sends the session cookie) → 'authenticated'
 *        → 'game_state' now, and again on every change (opponent joined, moves, the end)
 *        → 'opponent_presence' now, and when the opponent connects or disconnects
 *
 * If the connection drops (server restart, network), it reconnects after 1 s, 2 s, 4 s … up to
 * 10 s; the server sends the full current state again.
 * Close code 4401 (no session, or it was rejected) stops retrying and calls onAuthFailed.
 *
 * In the Android app (GitHub issue #72) there are no cookies: before every connect and reconnect
 * the app gets a single-use ticket (apiClient.socketParams → POST /ws-tickets) and opens
 * /ws/games/<id>?ticket=…&client=…. A 4401 there first tries once more with a new ticket (the
 * old one may have expired on a slow network), then calls onAuthFailed.
 * Close code 4409 (the access token has expired, or a logout) renews the session, then
 * reconnects.
 * Close codes that end the connection for good, without retrying (see FINAL_STATUSES): 4000
 * (the game left server memory, after its last state), 4404 (no such game), 4403 (not your
 * game), 4429 (too many messages or connections). `status` then says which.
 *
 * During an active game, hiding the page (another tab or app) closes the connection on purpose
 * and showing it again reconnects at once: being away for 1 minute loses (see onActiveChange).
 * In the Android app "hidden" is the app going to the background (a call, another app, the
 * screen locked) and "shown" is it coming back (GitHub issue #74); on the website, the page's
 * visibility (shared/native onAppActiveChange).
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  CLOSE_CODES,
  type ClientMessage,
  type Color,
  type GameView,
  type PromotionPiece,
  serverMessageSchema,
} from '../entities/game/index.ts';
import { apiClient, isSessionRejected, socketUrl } from '../shared/api/index.ts';
import { reportUpgradeRequired } from '../shared/lib/upgradeRequired.ts';
import { onAppActiveChange } from '../shared/native/index.ts';

/**
 * Why the connection ended for good (no more retries):
 *   ended      the game left server memory (rematch started, rematch window over, removed)
 *   not-found  no such game (e.g. the server restarted and live games were lost)
 *   forbidden  you don't play in this game
 *   limited    too many messages or connections
 */
export type FinalStatus = 'ended' | 'not-found' | 'forbidden' | 'limited' | 'outdated';

export type ConnectionStatus = 'connecting' | 'open' | 'reconnecting' | FinalStatus;

const FINAL_STATUSES: Partial<Record<number, FinalStatus>> = {
  [CLOSE_CODES.GAME_ENDED]: 'ended',
  [CLOSE_CODES.GAME_NOT_FOUND]: 'not-found',
  [CLOSE_CODES.NOT_A_PLAYER]: 'forbidden',
  [CLOSE_CODES.TOO_MANY_REQUESTS]: 'limited',
  [CLOSE_CODES.UPGRADE_REQUIRED]: 'outdated',
};

/** True once the connection has ended for good: nothing can be sent to this game any more. */
export function isFinalStatus(status: ConnectionStatus): status is FinalStatus {
  return (
    status === 'ended' ||
    status === 'not-found' ||
    status === 'forbidden' ||
    status === 'limited' ||
    status === 'outdated'
  );
}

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
  /**
   * performance.now() when the connection was lost, while it is being re-established (the
   * server's away countdown runs from about then, #74); undefined while connected.
   */
  lostAt?: number;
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
  const [lostAt, setLostAt] = useState<number>();
  const socketRef = useRef<WebSocket | null>(null);
  // True once the server closed with a final code: never connect again for this game, and
  // actions say the connection has ended (not "Reconnecting…"). A ref so `send` can read it.
  const stoppedRef = useRef(false);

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
    // purpose (see onActiveChange).
    let away = false;
    // True while the URL's query (the app's ticket) is being fetched: a connection is on its way.
    let preparing = false;
    // The app: a 4401 already led to one try with a new ticket (reset once authenticated).
    let ticketRetried = false;
    stoppedRef.current = false; // a new game id starts fresh

    function connect() {
      // The website: the cookie goes along, nothing to fetch first.
      if (!apiClient.usesTokens) {
        open(socketUrl(gameId));
        return;
      }
      if (preparing) return;
      preparing = true;
      apiClient.socketParams(gameId).then(
        (params) => {
          preparing = false;
          if (disposed || stoppedRef.current || away || socketRef.current) return;
          open(socketUrl(gameId, params));
        },
        (error: unknown) => {
          preparing = false;
          if (disposed) return;
          if (isSessionRejected(error)) {
            onAuthFailedRef.current();
            return;
          }
          // The ticket couldn't be fetched (no network, server down): try again later.
          setStatus('reconnecting');
          reconnectLater();
        },
      );
    }

    function open(url: string) {
      const socket = new WebSocket(url);
      socketRef.current = socket;

      // The browser sends the session cookie with the connection request; the server checks
      // it and the seat, then answers 'authenticated' and the state (below), or closes.
      socket.addEventListener('message', (event) => {
        let parsed: unknown;
        try {
          parsed = JSON.parse(String(event.data));
        } catch (err) {
          console.warn('Ignoring malformed socket message', err);
          return;
        }
        // Check the shape (entities/game/model/socket.ts): a message the app doesn't know, or one
        // that doesn't match, is a bug or a newer server; report it and ignore it.
        const checked = serverMessageSchema.safeParse(parsed);
        if (!checked.success) {
          console.warn('Ignoring an unexpected socket message', checked.error.issues);
          return;
        }
        const message = checked.data;
        switch (message.type) {
          case 'authenticated':
            retryDelayMs = 1_000;
            ticketRetried = false;
            setLostAt(undefined);
            setStatus('open');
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
          if (url.includes('ticket=') && !ticketRetried) {
            ticketRetried = true;
            setStatus('reconnecting');
            connect(); // once more, with a new ticket
            return;
          }
          onAuthFailedRef.current();
          return;
        }
        if (event.code === CLOSE_CODES.UPGRADE_REQUIRED) {
          // The app is too old for the server: the "Update required" screen takes over (#76).
          reportUpgradeRequired({ minVersion: event.reason || 'a newer version' });
        }
        const finalStatus = FINAL_STATUSES[event.code];
        if (finalStatus) {
          stoppedRef.current = true;
          clearTimeout(retryTimer);
          setStatus(finalStatus);
          setOpponentConnected(undefined);
          return;
        }
        setStatus('reconnecting');
        setLostAt((before) => before ?? performance.now()); // the first drop of this outage
        if (event.code === CLOSE_CODES.TOKEN_EXPIRED) {
          apiClient.renewSession().then(reconnectLater, (error: unknown) => {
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
      // Left, ended for good, or already connecting again.
      if (disposed || stoppedRef.current || away || socketRef.current || preparing) return;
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
    function onActiveChange(visible: boolean) {
      if (stoppedRef.current) return;
      if (!visible) {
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
    const stopWatchingActive = onAppActiveChange(onActiveChange);

    connect();
    return () => {
      disposed = true;
      stopWatchingActive();
      clearTimeout(retryTimer);
      socketRef.current?.close();
      socketRef.current = null;
    };
  }, [gameId]);

  const send = useCallback((message: ClientMessage) => {
    const socket = socketRef.current;
    if (socket?.readyState === WebSocket.OPEN) {
      socket.send(JSON.stringify(message));
    } else if (stoppedRef.current) {
      // Ended for good (e.g. 4429): nothing will reconnect, so don't say it will.
      setError({
        code: 'CONNECTION_ENDED',
        message: 'The connection to this game has ended. Reload the page.',
        at: performance.now(),
      });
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
    lostAt,
    move: (from, to, promotion) =>
      send({ type: 'move', from, to, ...(promotion && { promotion }) }),
    resign: () => send({ type: 'resign' }),
    offerDraw: () => send({ type: 'offer_draw' }),
    acceptDraw: () => send({ type: 'accept_draw' }),
    declineDraw: () => send({ type: 'decline_draw' }),
    offerRematch: () => send({ type: 'offer_rematch' }),
    acceptRematch: () => send({ type: 'accept_rematch' }),
    declineRematch: () => send({ type: 'decline_rematch' }),
  };
}
