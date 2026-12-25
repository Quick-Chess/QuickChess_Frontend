/** Games against the computer (GitHub issue #9). Import only from here. */
export {
  BOT_CATALOG_STALE_MS,
  useActiveBotGame,
  useBotCatalog,
  useCreateBotGame,
} from './api/botQueries.ts';
export {
  characterOfLevel,
  readBotSettings,
  saveBotSettings,
  settingsOfGame,
  toRequest,
} from './model/settings.ts';
export { useStartBotGame, type StartBotGame } from './model/useStartBotGame.ts';
export { BotSetupPage } from './ui/BotSetupPage.tsx';
export { RefusalNotice } from './ui/RefusalNotice.tsx';
export { PlayComputerCard } from './ui/PlayComputerCard.tsx';
