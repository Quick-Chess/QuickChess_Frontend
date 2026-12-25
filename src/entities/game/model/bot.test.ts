/**
 * The bot schemas against the backend's own examples (backend #62, #94: bots.service.ts,
 * game/types.ts), and the rejection of malformed data (#58).
 */
import { describe, expect, it } from 'vitest';
import { ApiError } from '../../../shared/api/ApiError.ts';
import { sampleGame } from '../../../test/helpers.tsx';
import { botCatalogSchema, botGameInProgress, botGameRequestSchema } from './bot.ts';
import {
  botViewSchema,
  gameSummarySchema,
  gameViewSchema,
  gameWithColorSchema,
  hasOneRealPlayer,
  hintToken,
} from './game.ts';
import { clientMessageSchema, serverMessageSchema } from './socket.ts';
import { pastGameSchema, pastGameSummarySchema } from './pastGame.ts';

/** GET /bots as the backend sends it with the engine running. */
const CATALOG = {
  enabled: true,
  engine: { name: 'Stockfish 17' },
  levels: [
    { level: 1, name: 'Beginner', approxElo: 800, description: 'Learning the moves.' },
    { level: 5, name: 'Club', approxElo: 1650, description: 'A relaxed club-night opponent.' },
    { level: 8, name: 'Maximum', approxElo: null, description: 'Full strength.' },
  ],
  characters: [
    {
      id: 'vera',
      name: 'Vera',
      level: 5,
      approxElo: 1650,
      style: 'aggressive',
      tagline: 'Straight for your king.',
      bio: 'Vera pushes pawns at your castle.',
      avatarKey: 'vera',
    },
    {
      id: 'custom',
      name: 'Custom',
      level: null,
      approxElo: null,
      style: 'balanced',
      tagline: 'Pick the strength yourself.',
      bio: 'An exact Elo.',
      avatarKey: 'custom',
    },
  ],
  custom: { eloMin: 1320, eloMax: 3190, thinkMsMin: 100, thinkMsMax: 3000, thinkMsDefault: 1000 },
  timeControls: [{ initialMs: 600_000, incrementMs: 0 }],
  hintsPerGame: 3,
};

const BOT = { color: 'black', name: 'Stockfish · Level 5', level: 5, elo: 1650 } as const;

describe('GET /bots', () => {
  it('accepts the catalogue, with the engine running and switched off', () => {
    expect(botCatalogSchema.parse(CATALOG)).toEqual(CATALOG);
    const off = { ...CATALOG, enabled: false, engine: null, custom: null };
    expect(botCatalogSchema.parse(off)).toEqual(off);
  });

  it.each([
    ['enabled missing', { ...CATALOG, enabled: undefined }],
    ['a level without a name', { ...CATALOG, levels: [{ level: 1, approxElo: 800 }] }],
    ['an Elo as text', { ...CATALOG, custom: { ...CATALOG.custom, eloMin: '1320' } }],
    ['no time controls', { ...CATALOG, timeControls: undefined }],
    ['a character without an avatar key', { ...CATALOG, characters: [{ id: 'x', name: 'X' }] }],
  ])('rejects %s', (_case, data) => {
    expect(botCatalogSchema.safeParse(data).success).toBe(false);
  });

  it('hints per game (#128); an older server without it → 3', () => {
    const { hintsPerGame: _hints, ...older } = CATALOG;
    expect(botCatalogSchema.parse(older).hintsPerGame).toBe(3);
    expect(botCatalogSchema.safeParse({ ...CATALOG, hintsPerGame: 'three' }).success).toBe(false);
  });

  it('characters (#127); an older server without them → none (the level cards)', () => {
    const { characters: _characters, ...older } = CATALOG;
    expect(botCatalogSchema.parse(older).characters).toEqual([]);
  });

  it("a game's bot: its character id; a game from before characters has none", () => {
    expect(botViewSchema.parse({ ...BOT, characterId: 'vera' }).characterId).toBe('vera');
    expect(botViewSchema.parse({ ...BOT, characterId: null }).characterId).toBeNull();
    expect(botViewSchema.parse(BOT).characterId).toBeUndefined();
  });

  it('a start by character (#127), by level, or by Elo', () => {
    for (const request of [
      { characterId: 'vera', color: 'white' },
      { level: 5, color: 'random' },
      { elo: 1800, thinkMs: 500, color: 'black' },
    ]) {
      expect(botGameRequestSchema.safeParse(request).success).toBe(true);
    }
  });
});

describe('hints (#128, backend #142)', () => {
  it('games carry hintsUsed and hintsLeft; an older server without them → 0 and null', () => {
    const { hintsUsed: _used, hintsLeft: _left, ...older } = sampleGame();
    expect(gameViewSchema.parse(older)).toMatchObject({ hintsUsed: 0, hintsLeft: null });
    expect(
      gameViewSchema.parse({ ...sampleGame(), bot: BOT, hintsUsed: 1, hintsLeft: 2 }),
    ).toMatchObject({ hintsUsed: 1, hintsLeft: 2 });
    expect(gameViewSchema.safeParse({ ...sampleGame(), hintsLeft: 'two' }).success).toBe(false);
  });

  it('request_hint, and the hint message (with and without a promotion)', () => {
    expect(clientMessageSchema.parse({ type: 'request_hint' })).toEqual({ type: 'request_hint' });
    const hint = { type: 'hint', from: 'g1', to: 'f3', hintsLeft: 2 };
    expect(serverMessageSchema.parse(hint)).toEqual(hint);
    const promotion = { type: 'hint', from: 'e7', to: 'e8', promotion: 'q', hintsLeft: 0 };
    expect(serverMessageSchema.parse(promotion)).toEqual(promotion);
  });

  it.each([
    ['a square as a number', { type: 'hint', from: 7, to: 'f3', hintsLeft: 2 }],
    ['no hintsLeft', { type: 'hint', from: 'g1', to: 'f3' }],
    ['a king promotion', { type: 'hint', from: 'e7', to: 'e8', promotion: 'k', hintsLeft: 1 }],
  ])('refuses a hint with %s', (_case, message) => {
    expect(serverMessageSchema.safeParse(message).success).toBe(false);
  });

  it('the hint token: moves played and takebacks, as the backend counts them', () => {
    expect(hintToken(sampleGame())).toBe('0:0');
    const moves = sampleGame({
      moves: [{ color: 'white', from: 'e2', to: 'e4', san: 'e4', clockMsLeft: 1 }],
    }).moves;
    expect(hintToken({ moves, takebacks: 2 })).toBe('1:2');
  });

  it('a saved game says at which moves hints were shown; older ones → none', () => {
    const saved = {
      gameId: 'Past2345',
      white: { name: 'alice' },
      black: { name: 'Stockfish · Level 5' },
      yourColor: 'white',
      result: { winner: 'white', reason: 'checkmate' },
      outcome: 'win',
      timeControl: { initialMs: 600_000, incrementMs: 0 },
      finalClock: { whiteMs: 1, blackMs: 1 },
      finalFen: 'x',
      movesPlayed: 0,
      moves: [],
      rematchOf: null,
      bot: BOT,
      takebacks: 0,
      assisted: true,
      hintsUsed: 2,
      createdAt: '2026-12-23T10:00:00.000Z',
      startedAt: '2026-12-23T10:00:00.000Z',
      endedAt: '2026-12-23T10:05:00.000Z',
    };
    expect(pastGameSchema.parse(saved).hintPlies).toEqual([]);
    expect(pastGameSchema.parse({ ...saved, hintPlies: [0, 4] }).hintPlies).toEqual([0, 4]);
  });
});

describe('the bot in a game', () => {
  it('a level bot, a custom Elo, and full strength', () => {
    expect(botViewSchema.parse(BOT)).toEqual(BOT);
    expect(
      botViewSchema.parse({ ...BOT, name: 'Stockfish · 2000', level: null, elo: 2000 }),
    ).toMatchObject({ level: null, elo: 2000 });
    expect(botViewSchema.parse({ ...BOT, level: 8, elo: null })).toMatchObject({ elo: null });
  });

  it('rejects a bot without a colour or with a fractional level', () => {
    expect(botViewSchema.safeParse({ ...BOT, color: 'red' }).success).toBe(false);
    expect(botViewSchema.safeParse({ ...BOT, level: 2.5 }).success).toBe(false);
  });

  it('games carry bot, takebacks and assisted; an older server without them → defaults', () => {
    const game = sampleGame();
    const { bot: _bot, takebacks: _takebacks, assisted: _assisted, ...older } = game;
    expect(gameViewSchema.parse(older)).toMatchObject({
      bot: null,
      takebacks: 0,
      assisted: false,
    });
    expect(gameViewSchema.parse({ ...game, bot: BOT, takebacks: 2, assisted: true })).toMatchObject(
      { bot: BOT, takebacks: 2, assisted: true },
    );
    expect(gameViewSchema.safeParse({ ...game, takebacks: 'two' }).success).toBe(false);
  });

  it('an aborted game: no winner, and why (live games only)', () => {
    const result = { winner: null, reason: 'aborted', abortedBecause: 'engine_failure' };
    expect(gameViewSchema.parse({ ...sampleGame(), status: 'finished', result }).result).toEqual(
      result,
    );
    const bad = { ...result, abortedBecause: 'tired' };
    expect(gameViewSchema.safeParse({ ...sampleGame(), result: bad }).success).toBe(false);
  });

  it('the lobby line and a past game carry the bot too', () => {
    const line = {
      gameId: 'AbCd2345',
      status: 'active',
      yourColor: 'white',
      opponent: { name: 'Stockfish · Level 5' },
      movesPlayed: 4,
      bot: BOT,
      takebacks: 1,
      createdAt: '2026-12-23T10:00:00.000Z',
    };
    expect(gameSummarySchema.parse(line)).toMatchObject({ bot: BOT, takebacks: 1 });

    const past = {
      gameId: 'Past2345',
      yourColor: 'white',
      opponent: { name: 'Stockfish · Level 5' },
      result: { winner: null, reason: 'aborted' },
      outcome: 'aborted',
      movesPlayed: 0,
      bot: BOT,
      takebacks: 0,
      assisted: false,
      hintsUsed: 0,
      endedAt: '2026-12-23T10:05:00.000Z',
    };
    expect(pastGameSummarySchema.parse(past)).toMatchObject({ outcome: 'aborted', bot: BOT });
  });
});

describe('POST /games/bot request', () => {
  it('a level, or a custom Elo with an optional think time', () => {
    expect(botGameRequestSchema.safeParse({ level: 3, color: 'random' }).success).toBe(true);
    expect(botGameRequestSchema.safeParse({ elo: 1800, color: 'white' }).success).toBe(true);
    expect(
      botGameRequestSchema.safeParse({ elo: 1800, thinkMs: 500, color: 'black' }).success,
    ).toBe(true);
  });

  it('rejects a request without a strength or colour', () => {
    expect(botGameRequestSchema.safeParse({ color: 'white' }).success).toBe(false);
    expect(botGameRequestSchema.safeParse({ level: 3 }).success).toBe(false);
    expect(botGameRequestSchema.safeParse({ level: 0, color: 'white' }).success).toBe(false);
  });
});

describe('botGameInProgress (409 BOT_GAME_LIMIT → "Continue that game")', () => {
  it('the game id from the details', () => {
    const error = new ApiError(409, 'BOT_GAME_LIMIT', 'x', {}, { details: { gameId: 'Bot23456' } });
    expect(botGameInProgress(error)).toBe('Bot23456');
  });

  it('undefined for another error, missing or malformed details, or not an ApiError', () => {
    expect(
      botGameInProgress(new ApiError(503, 'BOT_BUSY', 'x', {}, { details: { gameId: 'A' } })),
    ).toBeUndefined();
    expect(botGameInProgress(new ApiError(409, 'BOT_GAME_LIMIT', 'x'))).toBeUndefined();
    expect(
      botGameInProgress(new ApiError(409, 'BOT_GAME_LIMIT', 'x', {}, { details: { gameId: 7 } })),
    ).toBeUndefined();
    expect(botGameInProgress({ code: 'BOT_GAME_LIMIT', details: { gameId: 'A' } })).toBeUndefined();
  });
});

describe('a game needs one real player: the bot never plays your side', () => {
  const game = sampleGame();
  const asWhite = { color: 'white', name: 'Stockfish · Level 5', level: 5, elo: 1650 } as const;

  it('the join or start answer: bot on the other side → accepted; on yours → refused', () => {
    expect(gameWithColorSchema.safeParse({ ...game, bot: BOT, yourColor: 'white' }).success).toBe(
      true,
    );
    expect(
      gameWithColorSchema.safeParse({ ...game, bot: asWhite, yourColor: 'white' }).success,
    ).toBe(false);
    // A game between two people has no bot: nothing to check.
    expect(gameWithColorSchema.safeParse({ ...game, yourColor: 'black' }).success).toBe(true);
  });

  it('the game_state message', () => {
    const message = (bot: unknown, yourColor: string) =>
      serverMessageSchema.safeParse({ type: 'game_state', game: { ...game, bot }, yourColor });
    expect(message(BOT, 'white').success).toBe(true);
    expect(message(asWhite, 'white').success).toBe(false);
  });

  it('lobby lines and past games', () => {
    const line = {
      gameId: 'AbCd2345',
      status: 'active',
      yourColor: 'black',
      opponent: null,
      movesPlayed: 0,
      bot: BOT,
      createdAt: '2026-12-23T10:00:00.000Z',
    };
    expect(gameSummarySchema.safeParse(line).success).toBe(false);
    expect(gameSummarySchema.safeParse({ ...line, yourColor: 'white' }).success).toBe(true);

    const past = {
      gameId: 'Past2345',
      yourColor: 'black',
      opponent: { name: 'Stockfish · Level 5' },
      result: { winner: 'black', reason: 'checkmate' },
      outcome: 'win',
      movesPlayed: 20,
      bot: BOT,
      endedAt: '2026-12-23T10:05:00.000Z',
    };
    expect(pastGameSummarySchema.safeParse(past).success).toBe(false);
  });

  it('hasOneRealPlayer', () => {
    expect(hasOneRealPlayer({ bot: null, yourColor: 'white' })).toBe(true);
    expect(hasOneRealPlayer({ bot: BOT, yourColor: 'white' })).toBe(true);
    expect(hasOneRealPlayer({ bot: BOT, yourColor: 'black' })).toBe(false);
  });
});
