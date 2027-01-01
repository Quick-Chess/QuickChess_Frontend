/**
 * Names for the admin's bot numbers (#175). The backend counts by character id and level only;
 * the names come from the bot catalogue (GET /bots, the same the bot setup shows). Without it (not
 * loaded, or an id it no longer lists), the id itself is shown.
 */
import { useQuery } from '@tanstack/react-query';
import { CUSTOM_LEVEL_KEY, NO_CHARACTER_KEY, type BotLive } from '../../../entities/admin/index.ts';
import { botKeys, botsApi, type BotCharacter } from '../../../entities/game/index.ts';
import type { Status } from '../../../shared/charts/status.ts';

/** As long as the bot setup keeps it (features/bot BOT_CATALOG_STALE_MS). */
const CATALOG_STALE_MS = 5 * 60 * 1000;

/** The characters by id; empty until the catalogue loads (or if it can't). */
export function useBotCharacters(): ReadonlyMap<string, BotCharacter> {
  const catalog = useQuery({
    queryKey: botKeys.catalog(),
    queryFn: () => botsApi.catalog(),
    staleTime: CATALOG_STALE_MS,
  });
  const characters = catalog.data?.characters ?? [];
  return new Map(characters.map((c) => [c.id, c]));
}

/** "Vera", "No character" (id null or "none"), or the id when the catalogue doesn't know it. */
export function characterName(
  id: string | null,
  characters: ReadonlyMap<string, BotCharacter>,
): string {
  if (id === null || id === NO_CHARACTER_KEY) return 'No character';
  return characters.get(id)?.name ?? id;
}

/** "Level 5", or "Custom Elo" (null or "custom"). */
export function levelName(level: number | string | null): string {
  if (level === null || level === CUSTOM_LEVEL_KEY) return 'Custom Elo';
  return `Level ${level}`;
}

/** Levels in order (1…8), then Custom Elo last. */
export function compareLevelKeys(a: string, b: string): number {
  const rank = (key: string) => (key === CUSTOM_LEVEL_KEY ? Infinity : Number(key));
  return rank(a) - rank(b) || a.localeCompare(b);
}

/** The engine's state as a status (icon + word); "Off" when bot games are turned off. */
export function engineStatus(bots: BotLive): { status: Status; label: string } {
  if (!bots.enabled) return { status: 'unknown', label: 'Off' };
  switch (bots.engine.state) {
    case 'ready':
      return { status: 'good', label: 'Ready' };
    case 'degraded':
      return { status: 'warning', label: 'Degraded' };
    case 'unavailable':
      return { status: 'critical', label: 'Unavailable' };
  }
}
