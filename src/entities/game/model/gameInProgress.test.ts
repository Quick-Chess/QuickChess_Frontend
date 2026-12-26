/** 409 GAME_IN_PROGRESS (backend #175): which game you already have. */
import { describe, expect, it } from 'vitest';
import { ApiError } from '../../../shared/api/ApiError.ts';
import { gameInProgress } from './gameInProgress.ts';

const refused = (details: unknown, code = 'GAME_IN_PROGRESS') =>
  new ApiError(409, code, 'x', {}, { details });

describe('gameInProgress', () => {
  it('your game: its id and whether it waits or is being played', () => {
    expect(gameInProgress(refused({ gameId: 'AbCd2345', status: 'waiting' }))).toEqual({
      gameId: 'AbCd2345',
      status: 'waiting',
    });
    expect(gameInProgress(refused({ gameId: 'Bot23456', status: 'active' }))).toEqual({
      gameId: 'Bot23456',
      status: 'active',
    });
  });

  it('undefined for another code, missing or malformed details, or not an ApiError', () => {
    expect(gameInProgress(refused({ gameId: 'A', status: 'active' }, 'GAME_FULL'))).toBeUndefined();
    expect(gameInProgress(refused(undefined))).toBeUndefined();
    expect(gameInProgress(refused({ gameId: 7, status: 'active' }))).toBeUndefined();
    expect(gameInProgress(refused({ gameId: 'A', status: 'finished' }))).toBeUndefined();
    expect(
      gameInProgress({ code: 'GAME_IN_PROGRESS', details: { gameId: 'A', status: 'active' } }),
    ).toBeUndefined();
  });
});
