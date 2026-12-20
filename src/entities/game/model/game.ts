/**
 * Games as the backend sends them (zod schemas; the types come from them with z.infer).
 *
 * Mirrors the backend's src/game/types.ts. Every HTTP response and socket message is checked
 * against these at the boundary (shared/api/ApiClient.ts, the game socket), so the rest of the
 * app can trust the shapes. Unknown extra fields are dropped; a missing or wrong field is a bug
 * (frontend and backend out of step) and is reported, not shown to the player.
 */
import { z } from 'zod';
import { isoDateSchema, playerSchema } from '../../player/model/player.ts';

export const colorSchema = z.enum(['white', 'black']);
export type Color = z.infer<typeof colorSchema>;

export const gameStatusSchema = z.enum(['waiting', 'active', 'finished']);
export type GameStatus = z.infer<typeof gameStatusSchema>;

export const gameEndReasonSchema = z.enum([
  'checkmate',
  'resignation',
  'timeout',
  /** White didn't play the opening move within 60 s: White loses. */
  'no_first_move',
  /** A player was disconnected for 1 minute: they lose. */
  'disconnected',
  'stalemate',
  'insufficient_material',
  'threefold_repetition',
  'fifty_move_rule',
  'draw_agreed',
]);
export type GameEndReason = z.infer<typeof gameEndReasonSchema>;

export const gameResultSchema = z.object({
  /** null = a draw (see `reason`). */
  winner: colorSchema.nullable(),
  reason: gameEndReasonSchema,
});
export type GameResult = z.infer<typeof gameResultSchema>;

const msSchema = z.number();

/** Clocks as sent by the server: time left at the moment the message was created. */
export const clockViewSchema = z.object({
  whiteMs: msSchema,
  blackMs: msSchema,
  running: colorSchema.nullable(),
});
export type ClockView = z.infer<typeof clockViewSchema>;

/** What the creator asks for; 'random' is decided by the server. */
export const colorChoiceSchema = z.enum(['white', 'black', 'random']);
export type ColorChoice = z.infer<typeof colorChoiceSchema>;

export const timeControlSchema = z.object({ initialMs: msSchema, incrementMs: msSchema });
export type TimeControl = z.infer<typeof timeControlSchema>;

export const squareSchema = z.string();
export type Square = z.infer<typeof squareSchema>;

export const promotionPieceSchema = z.enum(['q', 'r', 'b', 'n']);
export type PromotionPiece = z.infer<typeof promotionPieceSchema>;

export const playedMoveSchema = z.object({
  color: colorSchema,
  from: squareSchema,
  to: squareSchema,
  promotion: promotionPieceSchema.optional(),
  san: z.string(),
  /** The mover's clock right after the move (increment included). */
  clockMsLeft: msSchema,
});
export type PlayedMove = z.infer<typeof playedMoveSchema>;

/** After the end: an offer to play again; accepted → a new game with colors swapped. */
export const rematchStateSchema = z.object({
  offeredBy: colorSchema.nullable(),
  declinedBy: colorSchema.nullable(),
  /** The new game's id once accepted; both browsers go there. */
  nextGameId: z.string().nullable(),
  /**
   * The rematch window is over (1 minute passed, or a player left): no more offers. The game
   * is gone from the server's memory; saved games are in Past games.
   */
  closed: z.boolean(),
});
export type RematchState = z.infer<typeof rematchStateSchema>;

export const gameViewSchema = z.object({
  gameId: z.string(),
  status: gameStatusSchema,
  white: playerSchema.nullable(),
  black: playerSchema.nullable(),
  timeControl: timeControlSchema,
  fen: z.string(),
  turn: colorSchema,
  moves: z.array(playedMoveSchema),
  clock: clockViewSchema,
  /** Time left for White's opening move (or lose); null when not applicable. */
  firstMoveMsLeft: msSchema.nullable(),
  /**
   * Per player: time left to come back (or lose); null while there. Away = no connection:
   * tab closed, network lost, or the game page hidden (another tab or app) during the game.
   */
  disconnectMsLeft: z.object({ white: msSchema.nullable(), black: msSchema.nullable() }),
  drawOffer: colorSchema.nullable(),
  result: gameResultSchema.nullable(),
  rematch: rematchStateSchema,
  /** The game this one is a rematch of; null if it isn't one. */
  rematchOf: z.string().nullable(),
  createdAt: isoDateSchema,
  startedAt: isoDateSchema.nullable(),
  endedAt: isoDateSchema.nullable(),
});
export type GameView = z.infer<typeof gameViewSchema>;

/** POST /games and POST /games/:id/join also say which side the caller plays. */
export const gameWithColorSchema = gameViewSchema.extend({ yourColor: colorSchema });
export type GameWithColor = z.infer<typeof gameWithColorSchema>;

/** GET /me/games: your games waiting for an opponent or in progress, newest first. */
export const gameSummarySchema = z.object({
  gameId: z.string(),
  status: gameStatusSchema,
  yourColor: colorSchema,
  /** null while nobody has joined. */
  opponent: playerSchema.nullable(),
  movesPlayed: z.number().int(),
  createdAt: isoDateSchema,
});
export type GameSummary = z.infer<typeof gameSummarySchema>;
