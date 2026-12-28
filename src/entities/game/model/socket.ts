/**
 * The game's WebSocket messages (zod schemas). Mirrors the backend's src/websocket/protocol.ts.
 * Messages from the server are checked with serverMessageSchema before the app uses them.
 */
import { z } from 'zod';
import { playerSchema } from '../../player/model/player.ts';
import {
  colorSchema,
  gameViewSchema,
  hasOneRealPlayer,
  ONE_REAL_PLAYER,
  promotionPieceSchema,
  squareSchema,
} from './game.ts';

/** Every action is on the connection's game (the id is in the URL), so none carries a game id. */
export const clientMessageSchema = z.discriminatedUnion('type', [
  z.object({
    type: z.literal('move'),
    from: squareSchema,
    to: squareSchema,
    promotion: promotionPieceSchema.optional(),
  }),
  z.object({ type: z.literal('resign') }),
  z.object({ type: z.literal('offer_draw') }),
  z.object({ type: z.literal('accept_draw') }),
  z.object({ type: z.literal('decline_draw') }),
  /** Bot games only (#94): on your turn, take back the bot's last move and yours. */
  z.object({ type: z.literal('takeback') }),
  /** Bot games only (#128, backend #142): on your turn, the engine's best move for you. */
  z.object({ type: z.literal('request_hint') }),
  /** Take the empty seat of a waiting game (Quick-Chess/QuickChess_Backend#222). */
  z.object({ type: z.literal('join') }),
  /** Watch a public game, after the server offered it (backend #222). */
  z.object({ type: z.literal('watch') }),
]);
export type ClientMessage = z.infer<typeof clientMessageSchema>;

export const serverMessageSchema = z.discriminatedUnion('type', [
  z.object({ type: z.literal('authenticated'), player: playerSchema }),
  /**
   * The game, and your role in it (backend #201): a player with their colour, or a spectator of a
   * public game (`yourColor: null`). An older server sends no role: a player.
   */
  z
    .object({
      type: z.literal('game_state'),
      game: gameViewSchema,
      role: z.enum(['player', 'spectator']).default('player'),
      yourColor: colorSchema.nullable(),
    })
    .refine((m) => (m.role === 'spectator') === (m.yourColor === null), {
      message: 'A spectator has no colour, and a player has one',
      path: ['yourColor'],
    })
    .refine(
      (m) => m.yourColor === null || hasOneRealPlayer({ bot: m.game.bot, yourColor: m.yourColor }),
      { ...ONE_REAL_PLAYER, path: ['game', 'bot'] },
    ),
  /** Players only: whether the opponent has the game open. */
  z.object({ type: z.literal('opponent_presence'), connected: z.boolean() }),
  /**
   * To everyone, spectators too (Quick-Chess/QuickChess_Backend#220): which players have the game
   * open (a bot always has). On connecting, and whenever a player connects or leaves.
   */
  z.object({ type: z.literal('presence'), white: z.boolean(), black: z.boolean() }),
  /**
   * Players only, after the result (Quick-Chess/QuickChess_Backend#221): whether the finished game
   * was saved (one attempt), i.e. is in your past games. Then the connection closes (4000).
   */
  z.object({ type: z.literal('game_saved'), saved: z.boolean() }),
  /**
   * To someone who isn't one of the game's players (Quick-Chess/QuickChess_Backend#222): a
   * waiting game's seat is free. Answer 'join' (or 'watch' when canWatch). Nothing of the game
   * arrives until then.
   */
  z.object({ type: z.literal('seat_available'), canWatch: z.boolean() }),
  /** To someone who isn't one of its players (backend #222): a public game being played. */
  z.object({ type: z.literal('seat_taken') }),
  /** How many watch the game (backend #201), each time it changes (backend #220). */
  z.object({ type: z.literal('spectators'), count: z.number().int() }),
  /**
   * Your hint (#128), to the tab that asked only, after the game_state that counts it.
   * hintsLeft: what is left after this one.
   */
  z.object({
    type: z.literal('hint'),
    from: squareSchema,
    to: squareSchema,
    promotion: promotionPieceSchema.optional(),
    hintsLeft: z.number().int(),
  }),
  z.object({
    type: z.literal('error'),
    code: z.string(),
    message: z.string(),
    details: z.unknown().optional(),
  }),
]);
/**
 * A server message as sent (before the schema's defaults: an older server leaves out `role`, and
 * the game's newer fields). Tests send these through the fake socket.
 */
export type ServerMessage = z.input<typeof serverMessageSchema>;

/** Close codes the server uses on the WebSocket. */
export const CLOSE_CODES = {
  SERVER_SHUTDOWN: 1001,
  /** The game left server memory, after its last game_state. Don't reconnect. */
  GAME_ENDED: 4000,
  /**
   * A Play search found no opponent in time (Quick-Chess/QuickChess_Backend#242), reason "No
   * opponent found". Don't reconnect: press Play again.
   */
  SEARCH_EXPIRED: 4001,
  /** No session cookie, or it is unknown or expired. */
  AUTH_FAILED: 4401,
  /** A private game that isn't yours: nobody may watch it (backend #201). Don't reconnect. */
  GAME_PRIVATE: 4403,
  /**
   * No such game in server memory (never existed, or removed). Don't reconnect. (Someone else's
   * private game is 4403 since backend #201.)
   */
  GAME_NOT_FOUND: 4404,
  /**
   * Connecting with a session that a sign-in on another device ended (reason "Signed in on
   * another device"). Sign in again; don't reconnect. Since Quick-Chess/QuickChess_Backend#220 an
   * open connection is never closed because its session ended (older servers did: signed out,
   * ended by an admin, account suspended).
   */
  SESSION_ENDED: 4409,
  /**
   * You opened this game again, on another device or in another tab
   * (Quick-Chess/QuickChess_Backend#220): that one has it now. Don't reconnect, or the two would
   * keep taking it from each other.
   */
  GAME_OPENED_ELSEWHERE: 4410,
  /** Too many messages, or too many connections. Don't reconnect automatically. */
  TOO_MANY_REQUESTS: 4429,
  /** This app version is too old for the server (backend #100); the reason is the minimum. */
  UPGRADE_REQUIRED: 4426,
  /** A public game with as many spectators as it takes (backend #201). Don't reconnect. */
  SPECTATORS_FULL: 4430,
  /**
   * You have a game of your own, so you may not watch this one (backend #175, #207: one game per
   * player). Also sent to a spectator who creates or joins a game elsewhere. Don't reconnect.
   */
  PLAYING_ANOTHER_GAME: 4431,
} as const;
