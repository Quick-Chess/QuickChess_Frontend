import { describe, expect, it } from 'vitest';
import { botLabel, botShortName, botStrength } from './botText.ts';

const level5 = { color: 'black', name: 'Stockfish · Level 5', level: 5, elo: 1650 } as const;
const full = { color: 'black', name: 'Stockfish · Level 8', level: 8, elo: null } as const;
const custom = { color: 'white', name: 'Stockfish · 1800', level: null, elo: 1800 } as const;

describe('bot labels', () => {
  it('a level: its number and approximate Elo', () => {
    expect(botLabel(level5)).toBe('Stockfish · Level 5 (≈1650)');
  });

  it('the top level has no Elo limit: full strength', () => {
    expect(botStrength(full)).toBe('Level 8 (full strength)');
  });

  it('a custom strength: its exact Elo', () => {
    expect(botLabel(custom)).toBe('Stockfish · Elo 1800');
  });

  it('the short name is the engine; a name without one still reads', () => {
    expect(botShortName(level5)).toBe('Stockfish');
    expect(botShortName({ ...level5, name: '' })).toBe('The computer');
  });
});
