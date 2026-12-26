/**
 * Games as the backend sends them (zod schemas; the types come from them with z.infer).
 *
 * Mirrors the backend's src/game/types.ts. Every HTTP response and socket message is checked
 * against these at the boundary (shared/api/ApiClient.ts, the game socket), so the rest of the
 * app can trust the shapes. Unknown extra fields are dropped; a missing or wrong field is a bug
 * (frontend and backend out of step) and is reported, not shown to the player.
 */
import { z } from 'zod';
import { ApiError } from '../../../shared/api/ApiError.ts';
import { isoDateSchema, playerSchema } from '../../player/model/player.ts';

export const colorSchema = z.enum(['white', 'black']);
export type Color = z.infer<typeof colorSchema>;

export const gameStatusSchema = z.enum(['waiting', 'active', 'finished']);

/**
 * Who may watch the game live (Quick-Chess/QuickChess_Backend#201): `public`, anyone signed in
 * with the link; `private` (the default), its players only. Chosen at creation, never changed.
 */
export const visibilitySchema = z.enum(['public', 'private']);
export type Visibility = z.infer<typeof visibilitySchema>;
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
  /**
   * Bot games only (#61): no result, not counted. The computer failed twice in a row, or the
   * opening move wasn't played within 60 s.
   */
  'aborted',
]);
export type GameEndReason = z.infer<typeof gameEndReasonSchema>;

export const gameResultSchema = z.object({
  /** null = a draw (see `reason`), or no result ('aborted'). */
  winner: colorSchema.nullable(),
  reason: gameEndReasonSchema,
  /** Only with 'aborted', in live games: why (past games keep the reason alone). */
  abortedBecause: z.enum(['engine_failure', 'no_first_move']).optional(),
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

/** The bot in a game: its side, display name and strength. Never engine output. */
export const botViewSchema = z.object({
  color: colorSchema,
  /** A display label, e.g. "Vera · Level 5" or "Stockfish · 1800" (also the bot side's player name). */
  name: z.string(),
  /** 1–8, or null for a custom Elo. */
  level: z.number().int().nullable(),
  /** The approximate Elo; null for full strength. */
  elo: z.number().int().nullable(),
  /**
   * Its character (#127; backend #141): "pip", …, or "custom" for an exact Elo. null for games
   * from before characters, or an older server.
   */
  characterId: z.string().nullable().optional(),
});
export type BotView = z.infer<typeof botViewSchema>;

/**
 * Every game has a real player: you. The bot (at most one, `bot`) plays the other side, never
 * yours, so a game can't be computer against computer. Checked on every answer that says your
 * side; one that breaks it is reported like any other wrong answer, never shown.
 */
export function hasOneRealPlayer(value: { bot: BotView | null; yourColor: Color }): boolean {
  return value.bot === null || value.bot.color !== value.yourColor;
}

/** The issue a broken rule reports. */
export const ONE_REAL_PLAYER = {
  message: 'The computer plays your side: a game needs one real player',
  path: ['bot'],
};

/**
 * On every game (#58): the bot (null in a game between two people) and the takebacks used.
 * Defaults keep the app working against a server from before bot games.
 */
export const botFields = {
  bot: botViewSchema.nullable().default(null),
  takebacks: z.number().int().default(0),
};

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
  ...botFields,
  /** Takebacks (or hints) were used: this game won't count in the record (#94). */
  assisted: z.boolean().default(false),
  /** Hints used in this bot game (#128, backend #142). */
  hintsUsed: z.number().int().default(0),
  /** Hints left in this game (3 to start); null in a game between two people. */
  hintsLeft: z.number().int().nullable().default(null),
  /** Public or private (backend #201); an older server has only private games. */
  visibility: visibilitySchema.default('private'),
  /** People watching it now (backend #201), each counted once. Never who. */
  spectators: z.number().int().default(0),
  createdAt: isoDateSchema,
  startedAt: isoDateSchema.nullable(),
  endedAt: isoDateSchema.nullable(),
});
export type GameView = z.infer<typeof gameViewSchema>;

/**
 * POST /games, POST /games/:id/join, and GET /games/:id for a player: the game and your side.
 * `role` is 'player' (backend #201; an older server doesn't send it).
 */
export const gameWithColorSchema = gameViewSchema
  .extend({ role: z.literal('player').default('player'), yourColor: colorSchema })
  .refine(hasOneRealPlayer, ONE_REAL_PLAYER);
export type GameWithColor = z.infer<typeof gameWithColorSchema>;

/** GET /games/:id of a public game being played, by someone who isn't playing (backend #201). */
export const spectatorGameSchema = gameViewSchema.extend({
  role: z.literal('spectator'),
  yourColor: z.null(),
});
export type SpectatorGame = z.infer<typeof spectatorGameSchema>;

/**
 * GET /games/:id of a waiting game, by someone who isn't in it (backend #201): enough to decide
 * whether to join (or, for a public game, watch). Never its moves or clocks.
 */
export const gamePreviewSchema = z.object({
  role: z.literal('visitor'),
  gameId: z.string(),
  status: z.literal('waiting'),
  visibility: visibilitySchema,
  creator: playerSchema,
  creatorColor: colorSchema,
  timeControl: timeControlSchema,
  canJoin: z.boolean(),
  /** A public game: watching is offered too. */
  canWatch: z.boolean(),
});
export type GamePreview = z.infer<typeof gamePreviewSchema>;

/** GET /games/:id: what you may see of the game, by your role in it (backend #201). */
export const gameAccessSchema = z.union([
  gamePreviewSchema,
  spectatorGameSchema,
  gameWithColorSchema,
]);
export type GameAccess = z.infer<typeof gameAccessSchema>;

/** GET /me/game: your game waiting for an opponent or in progress (or null: none). */
export const gameSummarySchema = z
  .object({
    gameId: z.string(),
    status: gameStatusSchema,
    yourColor: colorSchema,
    /** null while nobody has joined. */
    opponent: playerSchema.nullable(),
    movesPlayed: z.number().int(),
    ...botFields,
    createdAt: isoDateSchema,
  })
  .refine(hasOneRealPlayer, ONE_REAL_PLAYER);
export type GameSummary = z.infer<typeof gameSummarySchema>;

/** 409 GAME_IN_PROGRESS's details: the game you already have (backend #175). */
const gameInProgressDetailsSchema = z.object({
  gameId: z.string(),
  status: z.enum(['waiting', 'active']),
});
export type GameInProgress = z.infer<typeof gameInProgressDetailsSchema>;

/**
 * The game you already have, from a refused create, join or bot game start (409
 * GAME_IN_PROGRESS: one game per player), to lead you to it. Undefined for any other error, or
 * details that don't match.
 */
export function gameInProgress(error: unknown): GameInProgress | undefined {
  if (!(error instanceof ApiError) || error.code !== 'GAME_IN_PROGRESS') return undefined;
  const details = gameInProgressDetailsSchema.safeParse(error.details);
  return details.success ? details.data : undefined;
}

/**
 * Which position a hint is for: moves played and takebacks (the backend's botMoveToken). A
 * takeback and new moves can bring back the same number of moves in a different position, so
 * the number of moves alone isn't enough.
 */
export function hintToken(game: Pick<GameView, 'moves' | 'takebacks'>): string {
  return `${game.moves.length}:${game.takebacks}`;
}
