import { afterEach, describe, expect, it, vi } from 'vitest';
import { sampleGame } from '../../../test/helpers.tsx';
import { joinedGameFrom, joinedGameState } from './joinedGame.ts';

const joined = { ...sampleGame(), role: 'player' as const, yourColor: 'white' as const };

afterEach(() => {
  vi.useRealTimers();
});

describe('a join answer handed to the game page (#49)', () => {
  it('is used for its own game while fresh', () => {
    expect(joinedGameFrom(joinedGameState('AbCd2345', joined), 'AbCd2345')).toEqual(joined);
  });

  it('not for another game', () => {
    expect(joinedGameFrom(joinedGameState('AbCd2345', joined), 'ZzZz2345')).toBeUndefined();
  });

  it('not after 30 s (a reload keeps the router state)', () => {
    vi.useFakeTimers();
    const state = joinedGameState('AbCd2345', joined);
    vi.advanceTimersByTime(30_000);
    expect(joinedGameFrom(state, 'AbCd2345')).toBeUndefined();
  });

  it('no state, or something else in it → nothing', () => {
    expect(joinedGameFrom(null, 'AbCd2345')).toBeUndefined();
    expect(joinedGameFrom({ from: '/lobby' }, 'AbCd2345')).toBeUndefined();
    expect(
      joinedGameFrom({ joinedGame: { gameId: 'AbCd2345', game: {}, at: Date.now() } }, 'AbCd2345'),
    ).toBeUndefined();
  });
});
