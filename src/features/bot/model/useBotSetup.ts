/**
 * The bot setup's logic (#59), for BotSetupPage to show: the settings (remembered ones first)
 * and starting the game (useStartBotGame, which also handles refused starts). The settings are
 * remembered only when a game starts.
 */
import { useState } from 'react';
import type { BotCatalog, Visibility } from '../../../entities/game/index.ts';
import { loadBotSettings, saveBotSettings, toRequest, type BotSettings } from './settings.ts';
import { useStartBotGame } from './useStartBotGame.ts';

export type { Refusal } from './useStartBotGame.ts';

export function useBotSetup(catalog: BotCatalog) {
  const starter = useStartBotGame();
  const [settings, setSettingsState] = useState<BotSettings>(() => loadBotSettings(catalog));
  // The level chosen last: turning Advanced off goes back to it.
  const [lastLevel, setLastLevel] = useState(() =>
    settings.strength.kind === 'level' ? settings.strength.level : (catalog.levels[0]?.level ?? 1),
  );
  function setSettings(next: BotSettings) {
    setSettingsState(next);
    if (next.strength.kind === 'level') setLastLevel(next.strength.level);
  }

  return {
    ...starter,
    settings,
    setSettings,
    lastLevel,
    /** Start the game; `visibility` (backend #201) is chosen on the form each time. */
    start: (visibility?: Visibility) =>
      starter.start(toRequest(settings, catalog.characters, visibility), () =>
        saveBotSettings(settings),
      ),
  };
}
