/**
 * The schemas accept what the backend sends and refuse shapes the app can't use. Sample data:
 * src/test/helpers.tsx (also used by every screen test, so it must stay valid).
 */
import { describe, expect, it } from 'vitest';
import { ApiError } from '../../../shared/api/ApiError.ts';
import { ALICE, ALICE_USER, BOB, sampleGame } from '../../../test/helpers.tsx';
import { authResultSchema } from '../../player/model/player.ts';
import { gameInProgress, gameSummarySchema, gameViewSchema, gameWithColorSchema } from './game.ts';
import { pastGameSchema, pastGamesPageSchema, playerStatsSchema } from './pastGame.ts';
import { clientMessageSchema, serverMessageSchema } from './socket.ts';

const finished = sampleGame({
  status: 'finished',
  moves: [{ color: 'white', from: 'e2', to: 'e4', san: 'e4', clockMsLeft: 599_000 }],
  result: { winner: 'white', reason: 'resignation' },
  endedAt: '2026-01-01T00:05:00.000Z',
});

const pastGame = {
  gameId: 'AbCd2345',
  white: ALICE,
  black: BOB,
  yourColor: 'white',
  result: { winner: 'white', reason: 'resignation' },
  outcome: 'win',
  timeControl: { initialMs: 600_000, incrementMs: 0 },
  finalClock: { whiteMs: 599_000, blackMs: 600_000 },
  finalFen: 'rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1',
  movesPlayed: 1,
  moves: finished.moves,
  rematchOf: null,
  createdAt: '2026-01-01T00:00:00.000Z',
  startedAt: '2026-01-01T00:00:00.000Z',
  endedAt: '2026-01-01T00:05:00.000Z',
};

describe('game schemas: valid samples', () => {
  it('GameView (waiting, active, finished) and GameWithColor', () => {
    expect(gameViewSchema.parse(sampleGame())).toEqual(sampleGame());
    expect(
      gameViewSchema.safeParse(sampleGame({ status: 'waiting', black: null, startedAt: null }))
        .success,
    ).toBe(true);
    expect(gameViewSchema.parse(finished).result).toEqual(finished.result);
    expect(gameWithColorSchema.parse({ ...sampleGame(), yourColor: 'black' }).yourColor).toBe(
      'black',
    );
  });

  it('extra fields from a newer backend are dropped, not refused', () => {
    expect(gameViewSchema.parse({ ...sampleGame(), newField: 1 })).not.toHaveProperty('newField');
  });

  it('GameSummary, PastGame, PastGamesPage, PlayerStats, AuthResult', () => {
    expect(
      gameSummarySchema.safeParse({
        gameId: 'AbCd2345',
        status: 'waiting',
        yourColor: 'white',
        opponent: null,
        movesPlayed: 0,
        createdAt: '2026-01-01T00:00:00.000Z',
      }).success,
    ).toBe(true);
    expect(pastGameSchema.safeParse(pastGame).success).toBe(true);
    expect(
      pastGamesPageSchema.safeParse({
        games: [{ ...pastGame, opponent: BOB, endedAt: pastGame.endedAt }],
        page: 1,
        pageSize: 20,
        total: 1,
        totalPages: 1,
      }).success,
    ).toBe(true);
    expect(playerStatsSchema.safeParse({ played: 3, wins: 1, losses: 1, draws: 1 }).success).toBe(
      true,
    );
    expect(authResultSchema.safeParse({ user: ALICE_USER }).success).toBe(true);
  });

  it('socket messages', () => {
    for (const message of [
      { type: 'authenticated', player: ALICE },
      { type: 'game_state', game: sampleGame(), yourColor: 'white' },
      { type: 'opponent_presence', connected: false },
      { type: 'error', code: 'NOT_YOUR_TURN', message: 'Not your turn' },
    ]) {
      expect(serverMessageSchema.safeParse(message).success).toBe(true);
    }
    expect(
      clientMessageSchema.safeParse({ type: 'move', from: 'e7', to: 'e8', promotion: 'q' }).success,
    ).toBe(true);
  });
});

describe('game schemas: invalid samples', () => {
  it.each([
    ['an unknown status', { status: 'paused' }],
    ['a missing clock', { clock: undefined }],
    ['a number as fen', { fen: 42 }],
    ['an unknown end reason', { result: { winner: null, reason: 'coin_toss' } }],
    ['a date that is not ISO', { createdAt: 'yesterday' }],
    [
      'a promotion that is not a piece',
      {
        moves: [
          { color: 'white', from: 'e7', to: 'e8', promotion: 'k', san: 'e8=K', clockMsLeft: 1 },
        ],
      },
    ],
  ])('GameView with %s', (_name, override) => {
    expect(gameViewSchema.safeParse({ ...sampleGame(), ...override }).success).toBe(false);
  });

  it('socket: an unknown type, or a known type with a wrong shape', () => {
    expect(serverMessageSchema.safeParse({ type: 'chat', text: 'hi' }).success).toBe(false);
    expect(serverMessageSchema.safeParse({ type: 'opponent_presence' }).success).toBe(false);
    expect(serverMessageSchema.safeParse({ type: 'game_state', game: {} }).success).toBe(false);
  });

  it('AuthResult without a user', () => {
    expect(authResultSchema.safeParse({}).success).toBe(false);
  });
});

describe('gameInProgress (409 GAME_IN_PROGRESS: one game per player, backend #175)', () => {
  const refused = (details: unknown) => new ApiError(409, 'GAME_IN_PROGRESS', 'x', {}, { details });

  it('your game and its status, waiting or being played', () => {
    expect(gameInProgress(refused({ gameId: 'Abc23456', status: 'waiting' }))).toEqual({
      gameId: 'Abc23456',
      status: 'waiting',
    });
    expect(gameInProgress(refused({ gameId: 'Bot23456', status: 'active' }))).toEqual({
      gameId: 'Bot23456',
      status: 'active',
    });
  });

  it('undefined for another error, missing or malformed details, or not an ApiError', () => {
    expect(
      gameInProgress(
        new ApiError(503, 'BOT_BUSY', 'x', {}, { details: { gameId: 'A', status: 'active' } }),
      ),
    ).toBeUndefined();
    expect(gameInProgress(new ApiError(409, 'GAME_IN_PROGRESS', 'x'))).toBeUndefined();
    expect(gameInProgress(refused({ gameId: 7, status: 'active' }))).toBeUndefined();
    expect(gameInProgress(refused({ gameId: 'A', status: 'finished' }))).toBeUndefined();
    expect(
      gameInProgress({ code: 'GAME_IN_PROGRESS', details: { gameId: 'A', status: 'active' } }),
    ).toBeUndefined();
  });
});
