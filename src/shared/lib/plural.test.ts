import { describe, expect, it } from 'vitest';
import { countOf, noun } from './plural.ts';

describe('plural (#190)', () => {
  it.each([
    [0, 'games'],
    [1, 'game'],
    [2, 'games'],
  ])('%i → %s', (count, word) => expect(noun(count, 'game')).toBe(word));

  it('an irregular plural, and the count with its noun', () => {
    expect(noun(1, 'loss', 'losses')).toBe('loss');
    expect(noun(3, 'loss', 'losses')).toBe('losses');
    expect(countOf(1, 'move')).toBe('1 move');
    expect(countOf(31, 'move')).toBe('31 moves');
  });
});
