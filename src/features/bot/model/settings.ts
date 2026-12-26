/**
 * The bot setup's last settings, remembered in localStorage (`quickchess.botSettings`, #59).
 *
 * Read with care: the stored value is checked with zod, and against the catalogue it is used
 * with. A level that no longer exists, or an Elo or think time outside today's ranges, is
 * dropped (the defaults are used instead): the server's levels and ranges may change.
 */
import { z } from 'zod';
import type {
  BotCatalog,
  BotCharacter,
  BotGameRequest,
  BotView,
  Color,
  Visibility,
} from '../../../entities/game/index.ts';

export const BOT_SETTINGS_KEY = 'quickchess.botSettings';

const settingsSchema = z.object({
  strength: z.discriminatedUnion('kind', [
    z.object({ kind: z.literal('level'), level: z.number().int() }),
    z.object({ kind: z.literal('custom'), elo: z.number().int(), thinkMs: z.number().int() }),
  ]),
  color: z.enum(['white', 'black', 'random']),
});
export type BotSettings = z.infer<typeof settingsSchema>;
export type BotStrengthChoice = BotSettings['strength'];

/** The first visit: the first level, a random colour. */
export function defaultSettings(catalog: BotCatalog): BotSettings {
  return {
    strength: { kind: 'level', level: catalog.levels[0]?.level ?? 1 },
    color: 'random',
  };
}

/** A custom strength as the sliders start: the middle of the Elo range, the default think time. */
export function defaultCustom(custom: NonNullable<BotCatalog['custom']>): BotStrengthChoice {
  const middle = Math.round((custom.eloMin + custom.eloMax) / 2 / ELO_STEP) * ELO_STEP;
  return {
    kind: 'custom',
    elo: Math.min(custom.eloMax, Math.max(custom.eloMin, middle)),
    thinkMs: custom.thinkMsDefault,
  };
}

/** The sliders' steps (the catalogue gives ranges, not steps). */
export const ELO_STEP = 50;
export const THINK_STEP_MS = 100;

/** Does this strength still exist in the catalogue? */
export function fitsCatalog(strength: BotStrengthChoice, catalog: BotCatalog): boolean {
  if (strength.kind === 'level') return catalog.levels.some((l) => l.level === strength.level);
  const { custom } = catalog;
  return (
    custom !== null &&
    strength.elo >= custom.eloMin &&
    strength.elo <= custom.eloMax &&
    strength.thinkMs >= custom.thinkMsMin &&
    strength.thinkMs <= custom.thinkMsMax
  );
}

/** The remembered settings if they are valid and still fit the catalogue; else the defaults. */
export function loadBotSettings(catalog: BotCatalog, storage = safeStorage()): BotSettings {
  const fallback = defaultSettings(catalog);
  const stored = readBotSettings(storage);
  if (!stored) return fallback;
  // A stale strength is dropped; the colour is kept.
  return fitsCatalog(stored.strength, catalog) ? stored : { ...fallback, color: stored.color };
}

/** The remembered settings, zod-checked (not against a catalogue); undefined if none or invalid. */
export function readBotSettings(storage = safeStorage()): BotSettings | undefined {
  try {
    const raw = storage?.getItem(BOT_SETTINGS_KEY);
    if (!raw) return undefined;
    const parsed = settingsSchema.safeParse(JSON.parse(raw));
    return parsed.success ? parsed.data : undefined;
  } catch {
    return undefined;
  }
}

/**
 * The settings of a finished bot game, for Play again and Change settings (#60). The remembered
 * ones when they are this game's strength (they keep a "Random" colour and the think time);
 * otherwise rebuilt from the game: its level, or its Elo (the default think time), and the colour
 * you played.
 */
export function settingsOfGame(
  bot: BotView,
  yourColor: Color,
  remembered = readBotSettings(),
): BotSettings {
  const strength = remembered?.strength;
  const same =
    strength &&
    (strength.kind === 'level' ? strength.level === bot.level : strength.elo === bot.elo);
  if (remembered && same) return remembered;
  if (bot.level !== null)
    return { strength: { kind: 'level', level: bot.level }, color: yourColor };
  return {
    strength: { kind: 'custom', elo: bot.elo ?? 0, thinkMs: DEFAULT_THINK_MS },
    color: yourColor,
  };
}

/** A custom strength's think time when the game doesn't say it (the backend's default). */
const DEFAULT_THINK_MS = 1000;

export function saveBotSettings(settings: BotSettings, storage = safeStorage()): void {
  try {
    storage?.setItem(BOT_SETTINGS_KEY, JSON.stringify(settings));
  } catch {
    // Storage full or disabled (private mode): the settings just aren't remembered.
  }
}

/**
 * The request POST /games/bot gets for these settings. A level is sent as its character (#127)
 * when the catalogue has one: the backend keeps `level` for one release only. The settings keep
 * the level, not the character id: a level's number stays, while its character may be renamed.
 */
export function toRequest(
  settings: BotSettings,
  characters: LevelCharacter[] = [],
  /** Public or private (backend #201); not one of the remembered settings. */
  visibility: Visibility = 'private',
): BotGameRequest {
  const { strength, color } = settings;
  if (strength.kind === 'custom') {
    return { elo: strength.elo, thinkMs: strength.thinkMs, color, visibility };
  }
  const character = characterOfLevel(characters, strength.level);
  return character
    ? { characterId: character.id, color, visibility }
    : { level: strength.level, color, visibility };
}

/** What toRequest needs of a character: its id and level. */
export type LevelCharacter = Pick<BotCharacter, 'id' | 'level'>;

/** The character that plays this level, if the catalogue has one. */
export function characterOfLevel<C extends LevelCharacter>(
  characters: C[],
  level: number,
): C | undefined {
  return characters.find((character) => character.level === level);
}

/** localStorage, or undefined where it can't be used (disabled, or not a browser). */
function safeStorage(): Storage | undefined {
  try {
    return typeof localStorage === 'undefined' ? undefined : localStorage;
  } catch {
    return undefined;
  }
}
