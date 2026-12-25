import { describe, expect, it } from 'vitest';
import { analysisLink, pastGameLink, readPastGameState } from './pastGameLink.ts';

describe('the saved game links', () => {
  it('the replay and its analysis, with the id encoded', () => {
    expect(pastGameLink('Ab3dEf7h')).toBe('/past-games/Ab3dEf7h');
    expect(analysisLink('a/b')).toBe('/past-games/a%2Fb/analysis');
  });
});

describe('readPastGameState (#131)', () => {
  it.each([
    [{ endedWhileAway: true }, { endedWhileAway: true }],
    [{ endedWhileAway: 'yes' }, { endedWhileAway: false }],
    [{ endedWhileAway: false }, { endedWhileAway: false }],
    [{ other: 1 }, {}],
    [null, {}],
    [undefined, {}],
    ['endedWhileAway', {}],
  ])('%j → %j', (state, expected) => {
    expect(readPastGameState(state)).toEqual(expected);
  });
});
