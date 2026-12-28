/**
 * The connection to one game, without React (GitHub issue #51): useGameSocket.ts turns its events
 * into React state.
 *
 * One connection per game (backend issue #86), at /ws/games/<gameId>, as a player or, in a public
 * game, as a spectator (backend #201: `yourColor: null`). The browser sends the session cookie
 * with the connection request; nothing needs to be sent to start:
 *   connect → 'authenticated' → 'game_state' now and on every change → 'opponent_presence'
 *   (players only) and 'spectators' (the count, when it changes)
 * A spectator who takes the empty seat stays on this connection: the next 'game_state' has their
 * colour.
 *
 * The rules:
 * - **Nothing is sent before 'authenticated'** (GitHub issue #141): the server checks the session
 *   after the socket opens, and ignores what arrives before. Until then `send` answers
 *   'not-connected' (the page keeps its board and buttons locked meanwhile, useLiveGame).
 * - **Every message is checked** with zod (entities/game/model/socket.ts); one that doesn't match
 *   (a bug, or a newer server) is reported and ignored.
 * - **Reconnects** after 1 s, 2 s, 4 s … up to 10 s when the connection drops (server restart,
 *   network); 'authenticated' resets the delay. The server sends the full state again.
 * - **Close codes** (entities/game CLOSE_CODES):
 *   - 4401 (no session): `authFailed`, no retry;
 *   - 4409 (the session ended: signed out, ended by an admin, account suspended):
 *     `authFailed`, never again; there is nothing to renew. "Signed in on another device" (one
 *     device per account, backend #163) keeps that reason for the login screen;
 *   - final codes (FINAL_STATUSES: 4000, 4403, 4404, 4410, 4429, 4426, 4430, 4431): that status,
 *     never again. 4410: this game was opened on another device or tab (backend #220), which
 *     has it now; reconnecting would take it back, so only the person does that ("Play here");
 *   - anything else: reconnect.
 * - **Hidden page during an active game** (another tab or app; on phones the app in the
 *   background, GitHub issue #74): the connection is closed on purpose, so the server's 1-minute
 *   away rule starts and the opponent sees it; shown again → reconnect at once. Not while waiting
 *   (you may need another app to share the link), after the game (the connection has closed), or
 *   for a spectator (no away rule): `isActive` says when it applies.
 */
import {
  CLOSE_CODES,
  hintToken,
  serverMessageSchema,
  type ClientMessage,
  type Color,
  type GameView,
  type PromotionPiece,
} from '../../../entities/game/index.ts';
import { SIGNED_IN_ELSEWHERE_CLOSE_REASON } from '../../../shared/api/index.ts';
import { reportUpgradeRequired } from '../../../shared/lib/upgradeRequired.ts';

/**
 * Why the connection ended for good (no more retries):
 *   ended      the game left server memory (it ended: the result came first; or it was removed)
 *   not-found  no such game (e.g. the server restarted and live games were lost)
 *   search-expired  a Play search found no opponent in time (backend #242, 4001)
 *   private    someone else's private game: nobody may watch it (backend #201)
 *   full       a public game with as many spectators as it takes (backend #201)
 *   limited    too many messages or connections
 *   outdated   this app version is too old for the server (backend #100)
 *   opened-elsewhere  you opened this game on another device or tab, which has it now (#220)
 */
export type FinalStatus =
  | 'ended'
  | 'not-found'
  | 'search-expired'
  | 'private'
  | 'full'
  | 'playing-elsewhere'
  | 'opened-elsewhere'
  | 'limited'
  | 'outdated';

export type ConnectionStatus = 'connecting' | 'open' | 'reconnecting' | FinalStatus;

const FINAL_STATUSES: Partial<Record<number, FinalStatus>> = {
  [CLOSE_CODES.GAME_ENDED]: 'ended',
  [CLOSE_CODES.SEARCH_EXPIRED]: 'search-expired',
  [CLOSE_CODES.GAME_PRIVATE]: 'private',
  [CLOSE_CODES.GAME_NOT_FOUND]: 'not-found',
  [CLOSE_CODES.TOO_MANY_REQUESTS]: 'limited',
  [CLOSE_CODES.UPGRADE_REQUIRED]: 'outdated',
  [CLOSE_CODES.SPECTATORS_FULL]: 'full',
  [CLOSE_CODES.PLAYING_ANOTHER_GAME]: 'playing-elsewhere',
  [CLOSE_CODES.GAME_OPENED_ELSEWHERE]: 'opened-elsewhere',
};

const FINAL: ReadonlySet<ConnectionStatus> = new Set(
  Object.values(FINAL_STATUSES).filter((status) => status !== undefined),
);

/** True once the connection has ended for good: nothing can be sent to this game any more. */
export function isFinalStatus(status: ConnectionStatus): status is FinalStatus {
  return FINAL.has(status);
}

/** Why the session is gone: undefined (log in again) or another device took over. */
export type AuthFailure = 'signed-in-elsewhere' | undefined;

/**
 * What the server offers someone who isn't one of the game's players (backend #222): the empty
 * seat of a waiting game (watching it too when public), or watching a public game being played.
 */
export type SocketOffer = { kind: 'join'; canWatch: boolean } | { kind: 'watch' };

/** Which players have the game open. */
export interface PlayersPresence {
  white: boolean;
  black: boolean;
}

/** A hint from the server, stamped with the position it is for. */
export interface HintEvent {
  from: string;
  to: string;
  promotion?: PromotionPiece;
  hintsLeft: number;
  token: string;
}

/** What the client reports, by event name. */
export interface GameSocketEvents {
  /** The connection's state changed. */
  status: ConnectionStatus;
  /** The game's full state (on connect and on every change); `yourColor` null: watching. */
  state: { game: GameView; yourColor: Color | null };
  /** How many watch the game (backend #201), between states. */
  spectators: number;
  /** Whether the opponent has the game open; undefined: unknown (this side is disconnected). */
  presence: boolean | undefined;
  /**
   * Which players have the game open (backend #220, spectators too); undefined: unknown (this
   * side is disconnected, or an older server that doesn't send it).
   */
  players: PlayersPresence | undefined;
  /** After the result (backend #221): whether the finished game is in your past games. */
  saved: boolean;
  /** You aren't in the game yet (backend #222): what the server offers. */
  offer: SocketOffer;
  /** The server refused an action (illegal move, not your turn, …); details: e.g. retryable. */
  error: { code: string; message: string; details?: unknown };
  /**
   * Your hint (bot games, #128). token: hintToken of the last game_state before it, i.e. the
   * position it is for (the game_state that counts the hint comes first).
   */
  hint: HintEvent;
  /** The session is gone: log in again. */
  authFailed: AuthFailure;
}

type Listener<K extends keyof GameSocketEvents> = (value: GameSocketEvents[K]) => void;

/** What `send` did: sent, not connected right now (it reconnects), or ended for good. */
export type SendResult = 'sent' | 'not-connected' | 'ended';

export interface GameSocketClientOptions {
  /** The game's WebSocket address (shared/api socketUrl). */
  url: string;
  /** Whether the game is being played now (the hidden-page rule applies only then). */
  isActive(): boolean;
  /**
   * Call `listener(visible)` when the page or app is hidden or shown again (shared/native
   * onAppActiveChange). Returns the function that stops watching.
   */
  watchVisibility(listener: (visible: boolean) => void): () => void;
  /** The WebSocket class (tests pass a fake). Default: the browser's. */
  WebSocketClass?: typeof WebSocket;
}

const FIRST_RETRY_DELAY_MS = 1_000;
const MAX_RETRY_DELAY_MS = 10_000;

export class GameSocketClient {
  readonly #options: GameSocketClientOptions;
  readonly #listeners: { [K in keyof GameSocketEvents]: Set<Listener<K>> } = {
    status: new Set(),
    state: new Set(),
    presence: new Set(),
    players: new Set(),
    saved: new Set(),
    offer: new Set(),
    spectators: new Set(),
    error: new Set(),
    hint: new Set(),
    authFailed: new Set(),
  };
  #socket: WebSocket | null = null;
  #status: ConnectionStatus = 'connecting';
  #retryDelayMs = FIRST_RETRY_DELAY_MS;
  #retryTimer: ReturnType<typeof setTimeout> | undefined;
  /** hintToken of the last game_state: which position a hint that arrives now is for. */
  #token: string | undefined;
  /** Closed by `close()`: nothing more happens. */
  #disposed = false;
  /** Ended for good (a final code, or another device took over): never connect again. */
  #stopped = false;
  /** The page is hidden during an active game and the connection was closed on purpose. */
  #away = false;
  #stopWatching: (() => void) | undefined;

  constructor(options: GameSocketClientOptions) {
    this.#options = options;
  }

  get status(): ConnectionStatus {
    return this.#status;
  }

  /** Listen to one kind of event. Returns the function that stops listening. */
  on<K extends keyof GameSocketEvents>(event: K, listener: Listener<K>): () => void {
    const listeners = this.#listeners[event];
    listeners.add(listener);
    return () => {
      listeners.delete(listener);
    };
  }

  /** Connect, and watch the page's visibility. Call once. */
  start(): void {
    this.#stopWatching = this.#options.watchVisibility((visible) => this.#onVisibility(visible));
    this.#connect();
  }

  /** Disconnect for good (the page is left). No events after this. */
  close(): void {
    this.#disposed = true;
    this.#stopWatching?.();
    clearTimeout(this.#retryTimer);
    this.#socket?.close();
    this.#socket = null;
  }

  /** Send an action to the game, if connected and accepted ('authenticated', #141). */
  send(message: ClientMessage): SendResult {
    const socket = this.#socket;
    const WebSocketClass = this.#options.WebSocketClass ?? WebSocket;
    if (this.#status === 'open' && socket?.readyState === WebSocketClass.OPEN) {
      socket.send(JSON.stringify(message));
      return 'sent';
    }
    return this.#stopped ? 'ended' : 'not-connected';
  }

  #emit<K extends keyof GameSocketEvents>(event: K, value: GameSocketEvents[K]): void {
    if (this.#disposed) return;
    for (const listener of this.#listeners[event]) listener(value);
  }

  #setStatus(status: ConnectionStatus): void {
    this.#status = status;
    this.#emit('status', status);
  }

  #connect(): void {
    const WebSocketClass = this.#options.WebSocketClass ?? WebSocket;
    const socket = new WebSocketClass(this.#options.url);
    this.#socket = socket;
    socket.addEventListener('message', (event) => this.#onMessage(event.data));
    socket.addEventListener('close', (event) => this.#onClose(socket, event));
  }

  #onMessage(data: unknown): void {
    let parsed: unknown;
    try {
      parsed = JSON.parse(String(data));
    } catch (err) {
      console.warn('Ignoring malformed socket message', err);
      return;
    }
    const checked = serverMessageSchema.safeParse(parsed);
    if (!checked.success) {
      console.warn('Ignoring an unexpected socket message', checked.error.issues);
      return;
    }
    const message = checked.data;
    switch (message.type) {
      case 'authenticated':
        this.#retryDelayMs = FIRST_RETRY_DELAY_MS;
        this.#setStatus('open');
        break;
      case 'game_state':
        this.#token = hintToken(message.game);
        this.#emit('state', { game: message.game, yourColor: message.yourColor });
        break;
      case 'opponent_presence':
        this.#emit('presence', message.connected);
        break;
      case 'presence':
        this.#emit('players', { white: message.white, black: message.black });
        break;
      case 'game_saved':
        this.#emit('saved', message.saved);
        break;
      case 'seat_available':
        this.#emit('offer', { kind: 'join', canWatch: message.canWatch });
        break;
      case 'seat_taken':
        this.#emit('offer', { kind: 'watch' });
        break;
      case 'spectators':
        this.#emit('spectators', message.count);
        break;
      case 'error':
        this.#emit('error', {
          code: message.code,
          message: message.message,
          ...(message.details !== undefined && { details: message.details }),
        });
        break;
      case 'hint': {
        // Before any game_state there is no position to show it on: dropped.
        if (this.#token === undefined) break;
        const { type: _type, ...hint } = message;
        this.#emit('hint', { ...hint, token: this.#token });
        break;
      }
      default:
        break;
    }
  }

  #onClose(socket: WebSocket, event: CloseEvent): void {
    if (this.#socket === socket) this.#socket = null;
    if (this.#disposed) return;
    if (event.code === CLOSE_CODES.AUTH_FAILED) {
      this.#emit('authFailed', undefined);
      return;
    }
    if (event.code === CLOSE_CODES.UPGRADE_REQUIRED) {
      // The app is too old for the server: the "Update required" screen takes over (#76).
      reportUpgradeRequired({ minVersion: event.reason || 'a newer version' });
    }
    const finalStatus = FINAL_STATUSES[event.code];
    if (finalStatus) {
      this.#stop();
      this.#setStatus(finalStatus);
      this.#emit('presence', undefined);
      this.#emit('players', undefined);
      return;
    }
    if (event.code === CLOSE_CODES.SESSION_ENDED) {
      // The session is gone for good (better-auth sessions aren't renewed by the page;
      // Quick-Chess/QuickChess_Backend#131): sign in again. Another device taking over the
      // account keeps its own reason, so the login screen can say so.
      this.#stop();
      this.#emit(
        'authFailed',
        event.reason === SIGNED_IN_ELSEWHERE_CLOSE_REASON ? 'signed-in-elsewhere' : undefined,
      );
      return;
    }
    this.#setStatus('reconnecting');
    this.#emit('presence', undefined);
    this.#emit('players', undefined);
    if (this.#away) return; // closed on purpose; reconnects when the page is shown again
    this.#reconnectLater();
  }

  #stop(): void {
    this.#stopped = true;
    clearTimeout(this.#retryTimer);
  }

  #reconnectLater(): void {
    // Left, ended for good, away, or already connecting again.
    if (this.#disposed || this.#stopped || this.#away || this.#socket) return;
    clearTimeout(this.#retryTimer);
    this.#retryTimer = setTimeout(() => this.#connect(), this.#retryDelayMs);
    this.#retryDelayMs = Math.min(this.#retryDelayMs * 2, MAX_RETRY_DELAY_MS);
  }

  #onVisibility(visible: boolean): void {
    if (this.#stopped || this.#disposed) return;
    if (!visible) {
      if (!this.#options.isActive() || this.#away) return;
      this.#away = true;
      clearTimeout(this.#retryTimer);
      this.#socket?.close(1000, 'page hidden');
    } else if (this.#away) {
      this.#away = false;
      this.#retryDelayMs = FIRST_RETRY_DELAY_MS;
      clearTimeout(this.#retryTimer);
      this.#connect();
    }
  }
}
