/**
 * The bot setup's logic (#59), for BotSetupPage to show: the settings (remembered ones first),
 * starting the game once per click, and what a refused start says.
 *
 * - **One request per click:** Start is disabled from the click until the answer, and a second
 *   click before React re-renders is ignored too.
 * - **Refused starts** (`refusal`):
 *   - `BOT_BUSY` counts down from `Retry-After` (30 s if it's missing); Retry waits for zero;
 *   - `BOT_GAME_LIMIT` keeps the game to continue;
 *   - `BOT_UNAVAILABLE` asks for the catalogue again, so the page (and the lobby card) hide;
 *   - `VALIDATION_ERROR` goes next to its field (`fieldErrors`);
 *   - `429 RATE_LIMITED`: too many games started.
 * - On success the settings are remembered and the game page opens with the answer, so it
 *   doesn't join again (joinedGameState).
 */
import { useQueryClient } from '@tanstack/react-query';
import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router';
import {
  botGameInProgress,
  botKeys,
  joinedGameState,
  type BotCatalog,
} from '../../../entities/game/index.ts';
import { ApiError, isSessionRejected } from '../../../shared/api/index.ts';
import { toUserMessage } from '../../../shared/lib/errors.ts';
import { useCreateBotGame } from '../api/botQueries.ts';
import { loadBotSettings, saveBotSettings, toRequest, type BotSettings } from './settings.ts';

/** BOT_BUSY without a Retry-After: wait this long. */
const BUSY_FALLBACK_SECONDS = 30;

export type Refusal =
  | { kind: 'busy'; retryAt: number }
  | { kind: 'in-progress'; gameId: string | undefined; message: string }
  | { kind: 'message'; message: string };

export function useBotSetup(catalog: BotCatalog) {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const create = useCreateBotGame();
  const [settings, setSettingsState] = useState<BotSettings>(() => loadBotSettings(catalog));
  // The level chosen last: turning Advanced off goes back to it.
  const [lastLevel, setLastLevel] = useState(() =>
    settings.strength.kind === 'level' ? settings.strength.level : (catalog.levels[0]?.level ?? 1),
  );
  function setSettings(next: BotSettings) {
    setSettingsState(next);
    if (next.strength.kind === 'level') setLastLevel(next.strength.level);
  }
  const [refusal, setRefusal] = useState<Refusal>();
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const sending = useRef(false);
  const [now, setNow] = useSecondTicks(refusal?.kind === 'busy');

  async function start() {
    if (sending.current) return; // a second click before the first one's answer
    sending.current = true;
    setRefusal(undefined);
    setFieldErrors({});
    try {
      const game = await create.mutateAsync(toRequest(settings));
      saveBotSettings(settings);
      navigate(`/game/${game.gameId}`, { state: joinedGameState(game.gameId, game) });
    } catch (error) {
      sending.current = false;
      // A rejected session: the query client logs out (shared/api/queryClient.ts).
      if (isSessionRejected(error)) return;
      onRefused(error);
    }
  }

  function onRefused(error: unknown) {
    const code = error instanceof ApiError ? error.code : undefined;
    if (code === 'BOT_BUSY') {
      const seconds = (error as ApiError).retryAfterSeconds ?? BUSY_FALLBACK_SECONDS;
      const at = Date.now();
      setNow(at); // the countdown starts from now, not from the last tick
      setRefusal({ kind: 'busy', retryAt: at + seconds * 1000 });
    } else if (code === 'BOT_GAME_LIMIT') {
      setRefusal({
        kind: 'in-progress',
        gameId: botGameInProgress(error),
        message: toUserMessage(error),
      });
    } else if (code === 'VALIDATION_ERROR' && Object.keys((error as ApiError).fieldErrors).length) {
      setFieldErrors((error as ApiError).fieldErrors);
    } else if (code === 'RATE_LIMITED') {
      setRefusal({
        kind: 'message',
        message: 'Too many games started. Try again in a few minutes.',
      });
    } else {
      if (code === 'BOT_UNAVAILABLE') void queryClient.invalidateQueries({ queryKey: botKeys.all });
      setRefusal({ kind: 'message', message: toUserMessage(error) });
    }
  }

  const busySecondsLeft =
    refusal?.kind === 'busy' ? Math.max(0, Math.ceil((refusal.retryAt - now) / 1000)) : 0;

  return {
    settings,
    setSettings,
    lastLevel,
    start: () => void start(),
    starting: create.isPending,
    refusal,
    busySecondsLeft,
    fieldErrors,
  };
}

/** Date.now(), again every second while `active` (for the busy countdown); and its setter. */
function useSecondTicks(active: boolean) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!active) return;
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [active]);
  return [now, setNow] as const;
}
