/**
 * How a game's computer opponent is named (#60, #61): in the live game, Past games, the replay
 * and the lobby. Built from the bot's level and Elo, not by taking its `name` apart, so a level
 * and a custom strength read differently.
 */
import type { BotView, Color, GameResult } from '../model/game.ts';
import { resultHeadline } from './gameText.ts';

/** The engine's name for sentences: "Stockfish" from "Stockfish · Level 5". */
export function botShortName(bot: BotView): string {
  return bot.name.split(' · ')[0]?.trim() || 'The computer';
}

/** Its strength: "Level 5 (≈1650)", "Level 8 (full strength)", or "Elo 1800" for a custom one. */
export function botStrength(bot: BotView): string {
  if (bot.level !== null) {
    return `Level ${bot.level} (${bot.elo === null ? 'full strength' : `≈${bot.elo}`})`;
  }
  return bot.elo === null ? 'full strength' : `Elo ${bot.elo}`;
}

/** "Stockfish · Level 5 (≈1650)", "Stockfish · Elo 1800". */
export function botLabel(bot: BotView): string {
  return `${botShortName(bot)} · ${botStrength(bot)}`;
}

/**
 * The game-over headline against the computer (#127): "You beat Vera!", "Vera wins"; a draw or
 * an aborted game reads as in any game.
 */
export function botResultHeadline(result: GameResult, yourColor: Color, bot: BotView): string {
  if (result.reason === 'aborted' || result.winner === null) {
    return resultHeadline(result, yourColor);
  }
  const name = botShortName(bot);
  return result.winner === yourColor ? `You beat ${name}!` : `${name} wins`;
}
