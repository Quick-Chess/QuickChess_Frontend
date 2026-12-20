/**
 * The shapes the QuickChess backend sends and accepts.
 *
 * COPIED from the backend (../QuickChess_Backend; keep in sync by hand):
 *   src/game/types.ts                → game types
 *   src/websocket/protocol.ts        → WebSocket messages
 *   src/services/auth.service.ts     → User, AuthResult
 * Dates arrive as ISO strings (JSON has no Date type).
 */

export type Color = 'white' | 'black';

export type GameStatus = 'waiting' | 'active' | 'finished';

export type GameEndReason =
  | 'checkmate'
  | 'resignation'
  | 'timeout'
  /** White didn't play the opening move within 60 s: White loses. */
  | 'no_first_move'
  /** A player was disconnected for 1 minute: they lose. */
  | 'disconnected'
  | 'stalemate'
  | 'insufficient_material'
  | 'threefold_repetition'
  | 'fifty_move_rule'
  | 'draw_agreed';

export interface GameResult {
  /** null = a draw (see `reason`). */
  winner: Color | null;
  reason: GameEndReason;
}

/** Clocks as sent by the server: time left at the moment the message was created. */
export interface ClockView {
  whiteMs: number;
  blackMs: number;
  running: Color | null;
}

/** A player as the backend shows them: the username (ids are never sent). */
export interface Player {
  name: string;
}

/** What the creator asks for; 'random' is decided by the server. */
export type ColorChoice = Color | 'random';

export interface TimeControl {
  initialMs: number;
  incrementMs: number;
}

export type Square = string;

export type PromotionPiece = 'q' | 'r' | 'b' | 'n';

export interface PlayedMove {
  color: Color;
  from: Square;
  to: Square;
  promotion?: PromotionPiece;
  san: string;
  /** The mover's clock right after the move (increment included). */
  clockMsLeft: number;
}

export interface GameView {
  gameId: string;
  status: GameStatus;
  white: Player | null;
  black: Player | null;
  timeControl: TimeControl;
  fen: string;
  turn: Color;
  moves: PlayedMove[];
  clock: ClockView;
  /** Time left for White's opening move (or lose); null when not applicable. */
  firstMoveMsLeft: number | null;
  /**
   * Per player: time left to come back (or lose); null while there. Away = no connection:
   * tab closed, network lost, or the game page hidden (another tab or app) during the game.
   */
  disconnectMsLeft: { white: number | null; black: number | null };
  drawOffer: Color | null;
  result: GameResult | null;
  rematch: RematchState;
  /** The game this one is a rematch of; null if it isn't one. */
  rematchOf: string | null;
  createdAt: string;
  startedAt: string | null;
  endedAt: string | null;
}

/** After the end: an offer to play again; accepted → a new game with colors swapped. */
export interface RematchState {
  offeredBy: Color | null;
  declinedBy: Color | null;
  /** The new game's id once accepted; both browsers go there. */
  nextGameId: string | null;
  /**
   * The rematch window is over (1 minute passed, or a player left): no more offers. The game
   * is gone from the server's memory; saved games are in Past games.
   */
  closed: boolean;
}

/** GET /me/games: your games waiting for an opponent or in progress, newest first. */
export interface GameSummary {
  gameId: string;
  status: GameStatus;
  yourColor: Color;
  /** null while nobody has joined. */
  opponent: Player | null;
  movesPlayed: number;
  createdAt: string;
}

/** A game's result from your side. */
export type Outcome = 'win' | 'loss' | 'draw';

/** The Past games filter. */
export type ResultFilter = 'all' | Outcome;

/** GET /me/past-games: one finished game, from your side. */
export interface PastGameSummary {
  gameId: string;
  yourColor: Color;
  opponent: Player;
  result: GameResult;
  outcome: Outcome;
  movesPlayed: number;
  endedAt: string;
}

/** GET /me/past-games: one page (20 games), newest first. */
export interface PastGamesPage {
  games: PastGameSummary[];
  /** 1-based. */
  page: number;
  pageSize: number;
  total: number;
  totalPages: number;
}

/** GET /me/past-games/:id: a saved game with its moves, for the replay. */
export interface PastGame {
  gameId: string;
  white: Player;
  black: Player;
  yourColor: Color;
  result: GameResult;
  outcome: Outcome;
  timeControl: TimeControl;
  /** The clocks when the game ended. */
  finalClock: { whiteMs: number; blackMs: number };
  finalFen: string;
  movesPlayed: number;
  moves: PlayedMove[];
  rematchOf: string | null;
  createdAt: string;
  startedAt: string;
  endedAt: string;
}

/** GET /me/stats: an account's results over its saved games. */
export interface PlayerStats {
  played: number;
  wins: number;
  losses: number;
  draws: number;
}

/** POST /games and POST /games/:id/join also say which side the caller plays. */
export type GameWithColor = GameView & { yourColor: Color };

/** An account as the backend returns it (no id, never the password hash). */
export interface User {
  username: string;
  email: string;
  createdAt: string;
}

/**
 * GET /me, POST /auth/signup and POST /auth/login. The login token itself is in the httpOnly
 * session cookie, which page code cannot read; the browser sends it with every backend call.
 */
export interface AuthResult {
  user: User;
}

/** The backend's error body for every failed HTTP request. */
export interface ErrorBody {
  error: { code: string; message: string; details?: unknown; requestId?: string };
}

// ── WebSocket messages ───────────────────────────────────────────────────────

/** Every action is on the connection's game (the id is in the URL), so none carries a game id. */
export type ClientMessage =
  | { type: 'move'; from: Square; to: Square; promotion?: PromotionPiece }
  | { type: 'resign' }
  | { type: 'offer_draw' }
  | { type: 'accept_draw' }
  | { type: 'decline_draw' }
  | { type: 'offer_rematch' }
  | { type: 'accept_rematch' }
  | { type: 'decline_rematch' };

export type ServerMessage =
  | { type: 'authenticated'; player: Player }
  | { type: 'game_state'; game: GameView; yourColor: Color }
  | { type: 'opponent_presence'; connected: boolean }
  | { type: 'error'; code: string; message: string; details?: unknown };

/** Close codes the server uses on the WebSocket. */
export const CLOSE_CODES = {
  SERVER_SHUTDOWN: 1001,
  /** The game left server memory, after its last game_state. Don't reconnect. */
  GAME_ENDED: 4000,
  /** No session cookie, or it is unknown or expired. */
  AUTH_FAILED: 4401,
  /** The game exists, but you don't play in it. Don't reconnect. */
  NOT_A_PLAYER: 4403,
  /** No such game in server memory (never existed, or removed). Don't reconnect. */
  GAME_NOT_FOUND: 4404,
  /** The access token has expired (or you logged out): renew the session, then connect again. */
  TOKEN_EXPIRED: 4409,
  /** Too many messages, or too many connections. Don't reconnect automatically. */
  TOO_MANY_REQUESTS: 4429,
} as const;
