/** The remembered bot settings (#59): checked when read, dropped when stale. */
import { describe, expect, it } from 'vitest';
import type { BotCatalog } from '../../../entities/game/index.ts';
import {
  BOT_SETTINGS_KEY,
  defaultCustom,
  loadBotSettings,
  saveBotSettings,
  settingsOfGame,
  toRequest,
} from './settings.ts';

const CATALOG: BotCatalog = {
  enabled: true,
  engine: { name: 'Stockfish 17' },
  // An older server: no characters (the level cards); the characters have their own tests.
  characters: [],
  levels: [
    { level: 1, name: 'Beginner', approxElo: 800, description: 'a' },
    { level: 5, name: 'Club', approxElo: 1650, description: 'b' },
  ],
  custom: { eloMin: 1320, eloMax: 3190, thinkMsMin: 100, thinkMsMax: 3000, thinkMsDefault: 1000 },
  timeControls: [{ initialMs: 600_000, incrementMs: 0 }],
  hintsPerGame: 3,
};

function memoryStorage(initial?: unknown): Storage {
  const data = new Map<string, string>();
  if (initial !== undefined) {
    data.set(BOT_SETTINGS_KEY, typeof initial === 'string' ? initial : JSON.stringify(initial));
  }
  return {
    getItem: (key: string) => data.get(key) ?? null,
    setItem: (key: string, value: string) => void data.set(key, value),
    removeItem: (key: string) => void data.delete(key),
    clear: () => data.clear(),
    key: () => null,
    get length() {
      return data.size;
    },
  };
}

describe('loadBotSettings', () => {
  it('nothing stored → the first level, a random colour', () => {
    expect(loadBotSettings(CATALOG, memoryStorage())).toEqual({
      strength: { kind: 'level', level: 1 },
      color: 'random',
    });
  });

  it('valid settings that fit the catalogue → used as they are', () => {
    const level = { strength: { kind: 'level', level: 5 }, color: 'black' };
    const custom = { strength: { kind: 'custom', elo: 2000, thinkMs: 500 }, color: 'white' };
    expect(loadBotSettings(CATALOG, memoryStorage(level))).toEqual(level);
    expect(loadBotSettings(CATALOG, memoryStorage(custom))).toEqual(custom);
  });

  it.each([
    ['a level that no longer exists', { kind: 'level', level: 7 }],
    ['an Elo below the range', { kind: 'custom', elo: 1000, thinkMs: 500 }],
    ['a think time above the range', { kind: 'custom', elo: 2000, thinkMs: 9000 }],
  ])('%s → the default strength, the colour kept', (_case, strength) => {
    expect(loadBotSettings(CATALOG, memoryStorage({ strength, color: 'black' }))).toEqual({
      strength: { kind: 'level', level: 1 },
      color: 'black',
    });
  });

  it('a custom strength when the catalogue has no custom ranges → dropped', () => {
    const stored = { strength: { kind: 'custom', elo: 2000, thinkMs: 500 }, color: 'white' };
    expect(loadBotSettings({ ...CATALOG, custom: null }, memoryStorage(stored)).strength).toEqual({
      kind: 'level',
      level: 1,
    });
  });

  it.each([
    ['not JSON', '{oops'],
    ['the wrong shape', { strength: 'hard', color: 'white' }],
    ['an unknown colour', { strength: { kind: 'level', level: 1 }, color: 'red' }],
  ])('%s → the defaults', (_case, stored) => {
    expect(loadBotSettings(CATALOG, memoryStorage(stored))).toEqual({
      strength: { kind: 'level', level: 1 },
      color: 'random',
    });
  });

  it('storage that throws → the defaults; saving is skipped quietly', () => {
    const broken = {
      getItem: () => {
        throw new Error('disabled');
      },
      setItem: () => {
        throw new Error('full');
      },
    } as unknown as Storage;
    expect(loadBotSettings(CATALOG, broken).color).toBe('random');
    expect(() =>
      saveBotSettings({ strength: { kind: 'level', level: 1 }, color: 'white' }, broken),
    ).not.toThrow();
  });

  it('saved settings are read back', () => {
    const storage = memoryStorage();
    const settings = { strength: { kind: 'level', level: 5 }, color: 'white' } as const;
    saveBotSettings(settings, storage);
    expect(loadBotSettings(CATALOG, storage)).toEqual(settings);
  });
});

describe('toRequest and defaultCustom', () => {
  it('a level, or an exact Elo with its think time', () => {
    expect(toRequest({ strength: { kind: 'level', level: 5 }, color: 'black' })).toEqual({
      level: 5,
      color: 'black',
      visibility: 'private',
    });
    expect(
      toRequest({ strength: { kind: 'custom', elo: 2000, thinkMs: 500 }, color: 'random' }),
    ).toEqual({ elo: 2000, thinkMs: 500, color: 'random', visibility: 'private' });
  });

  it('the sliders start in the middle of the Elo range (on a step), at the default think time', () => {
    expect(defaultCustom(CATALOG.custom!)).toEqual({ kind: 'custom', elo: 2250, thinkMs: 1000 });
  });
});

describe('settingsOfGame (Play again, Change settings: #60)', () => {
  const level5 = { color: 'black', name: 'Stockfish · Level 5', level: 5, elo: 1650 } as const;
  const custom = { color: 'black', name: 'Stockfish · 2000', level: null, elo: 2000 } as const;

  it('the remembered settings when they are this game (they keep "Random" and the think time)', () => {
    const remembered = { strength: { kind: 'level', level: 5 }, color: 'random' } as const;
    expect(settingsOfGame(level5, 'white', remembered)).toEqual(remembered);
    const exact = {
      strength: { kind: 'custom', elo: 2000, thinkMs: 400 },
      color: 'random',
    } as const;
    expect(settingsOfGame(custom, 'white', exact)).toEqual(exact);
  });

  it('otherwise rebuilt from the game: its level or Elo, the colour you played', () => {
    const other = { strength: { kind: 'level', level: 1 }, color: 'random' } as const;
    expect(settingsOfGame(level5, 'white', other)).toEqual({
      strength: { kind: 'level', level: 5 },
      color: 'white',
    });
    expect(settingsOfGame(custom, 'white', undefined)).toEqual({
      strength: { kind: 'custom', elo: 2000, thinkMs: 1000 },
      color: 'white',
    });
  });
});

describe('toRequest with characters (#127)', () => {
  const characters = [
    { id: 'pip', level: 1 },
    { id: 'custom', level: null },
  ];

  it("a level with a character is sent as the character's id", () => {
    expect(
      toRequest({ strength: { kind: 'level', level: 1 }, color: 'white' }, characters),
    ).toEqual({ characterId: 'pip', color: 'white', visibility: 'private' });
  });

  it('a level without one (an older server) is sent as the level', () => {
    expect(
      toRequest({ strength: { kind: 'level', level: 5 }, color: 'black' }, characters),
    ).toEqual({ level: 5, color: 'black', visibility: 'private' });
    expect(toRequest({ strength: { kind: 'level', level: 1 }, color: 'black' })).toEqual({
      level: 1,
      color: 'black',
      visibility: 'private',
    });
  });

  it('a custom strength stays an Elo and think time', () => {
    const custom = { kind: 'custom', elo: 1800, thinkMs: 500 } as const;
    expect(toRequest({ strength: custom, color: 'random' }, characters)).toEqual({
      elo: 1800,
      thinkMs: 500,
      color: 'random',
      visibility: 'private',
    });
  });
});
