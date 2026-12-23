/**
 * The bot setup's last settings, remembered in localStorage (`quickchess.botSettings`, #59).
 *
 * Read with care: the stored value is checked with zod, and against the catalogue it is used
 * with. A level that no longer exists, or an Elo or think time outside today's ranges, is
 * dropped (the defaults are used instead): the server's levels and ranges may change.
 */
import { z } from 'zod';
import type { BotCatalog, BotGameRequest } from '../../../entities/game/index.ts';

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
  let stored: unknown;
  try {
    const raw = storage?.getItem(BOT_SETTINGS_KEY);
    if (!raw) return fallback;
    stored = JSON.parse(raw);
  } catch {
    return fallback;
  }
  const parsed = settingsSchema.safeParse(stored);
  if (!parsed.success) return fallback;
  // A stale strength is dropped; the colour is kept.
  return fitsCatalog(parsed.data.strength, catalog)
    ? parsed.data
    : { ...fallback, color: parsed.data.color };
}

export function saveBotSettings(settings: BotSettings, storage = safeStorage()): void {
  try {
    storage?.setItem(BOT_SETTINGS_KEY, JSON.stringify(settings));
  } catch {
    // Storage full or disabled (private mode): the settings just aren't remembered.
  }
}

/** The request POST /games/bot gets for these settings. */
export function toRequest(settings: BotSettings): BotGameRequest {
  const { strength, color } = settings;
  return strength.kind === 'level'
    ? { level: strength.level, color }
    : { elo: strength.elo, thinkMs: strength.thinkMs, color };
}

/** localStorage, or undefined where it can't be used (disabled, or not a browser). */
function safeStorage(): Storage | undefined {
  try {
    return typeof localStorage === 'undefined' ? undefined : localStorage;
  } catch {
    return undefined;
  }
}
