import { describe, expect, it } from 'vitest';
import { extractGameId, isGameId } from './gameId.ts';

describe('extractGameId', () => {
  it.each([
    ['AbCd2345', 'AbCd2345'],
    ['  AbCd2345 ', 'AbCd2345'],
    ['http://localhost:5173/game/AbCd2345', 'AbCd2345'],
    ['http://localhost:5173/game/AbCd2345?x=1#y', 'AbCd2345'],
  ])('%j → %j', (input, id) => {
    expect(extractGameId(input)).toBe(id);
  });

  it.each(['', 'AbCd234', 'AbCd23456', 'AbCd2340' /* 0 is not used */, 'http://x/game/'])(
    '%j → nothing',
    (input) => {
      expect(extractGameId(input)).toBeUndefined();
    },
  );

  it('isGameId checks the whole text', () => {
    expect(isGameId('AbCd2345')).toBe(true);
    expect(isGameId('xAbCd2345')).toBe(false);
  });
});
