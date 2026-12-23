import type { BotView } from '../../../entities/game/index.ts';

/** The engine's name for sentences: "Stockfish" from "Stockfish · Level 5". */
export function botShortName(bot: BotView): string {
  return bot.name.split(' · ')[0] || 'The computer';
}
