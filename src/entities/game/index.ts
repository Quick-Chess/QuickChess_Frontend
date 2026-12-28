/**
 * Games: models (zod schemas and their types), id helpers, the games API and query keys, the pure
 * game logic (replay positions and clocks, move and result texts, clock maths), the board and the
 * move strip.
 */
export * from './model/game.ts';
export * from './model/pastGame.ts';
export * from './model/publicGame.ts';
export * from './model/socket.ts';
export * from './model/bot.ts';
export * from './model/spectate.ts';
export { gameInProgress, type GameInProgress } from './model/gameInProgress.ts';
export { joinedGameFrom, joinedGameState, type JoinedGameState } from './model/joinedGame.ts';
export { GAME_ID_PATTERN, extractGameId, isGameId } from './model/gameId.ts';
export {
  analysisLink,
  pastGameLink,
  readPastGameState,
  type PastGameState,
} from './model/pastGameLink.ts';
export { gamesApi } from './api/gamesApi.ts';
export { botKeys, gameKeys, playerKeys } from './api/queryKeys.ts';
export { PUBLIC_GAMES_PAGE_SIZE, playersApi } from './api/playersApi.ts';
export { botsApi } from './api/botsApi.ts';
export { clocksAt, positionsOf, useReplay } from './lib/replay.ts';
export { describeHint, describeMove, describeMoves } from './lib/moveText.ts';
export {
  isCheck,
  resultHeadline,
  resultReason,
  spectatorHeadline,
  spectatorStatusText,
  statusText,
  timeControlText,
  youAreInCheck,
} from './lib/gameText.ts';
export { MoveReplay } from './ui/MoveReplay.tsx';
export {
  clockMsLeft,
  clockUrgency,
  searchMsLeft,
  disconnectMsLeft,
  firstMoveMsLeft,
  formatClock,
  useNow,
} from './lib/clock.ts';
export { GameBoard } from './ui/GameBoard.tsx';
export { BotAvatar } from './ui/BotAvatar.tsx';
export { BOT_AVATAR_KEYS, hasBotAvatar } from './ui/botAvatarArt.tsx';
export { AssistedBadge } from './ui/AssistedBadge.tsx';
export { botLabel, botResultHeadline, botShortName, botStrength } from './lib/botText.ts';
export {
  SavedVisibility,
  VisibilityBadge,
  VisibilityChoice,
  WatchingCount,
} from './ui/Visibility.tsx';
export { GameInProgressDialog } from './ui/GameInProgressDialog.tsx';
