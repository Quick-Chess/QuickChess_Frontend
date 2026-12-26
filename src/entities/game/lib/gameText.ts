import { type Color, type GameResult, type GameView, type TimeControl } from '../model/game.ts';
/** Sentences shown to the player about the game's state and result. */

const colorName = (color: Color) => (color === 'white' ? 'White' : 'Black');

/**
 * Why the game ended, in one short plain sentence: "White didn't make a move.", "You
 * resigned.", "Checkmate.". It never says who won: the headline ("You won" / "You lost" /
 * "Draw") or the Win/Loss badge already does. The player who caused the ending is "You" or
 * their color; for a spectator (`yourColor` null, backend #201) always the color.
 */
export function resultReason(result: GameResult | null, yourColor: Color | null): string {
  if (!result) return '';
  const loser: Color | null =
    result.winner === null ? null : result.winner === 'white' ? 'black' : 'white';
  const who = loser === null ? '' : loser === yourColor ? 'You' : colorName(loser);
  switch (result.reason) {
    case 'checkmate':
      return 'Checkmate.';
    case 'resignation':
      return `${who} resigned.`;
    case 'timeout':
      return loser ? `${who} ran out of time.` : 'Out of time, with no way left to checkmate.';
    case 'no_first_move':
      return `${who} didn't make a move.`;
    case 'disconnected':
      // Yours: say exactly why (#74), it may have been a phone call or another app.
      return loser === yourColor ? 'You were away for over 1 minute.' : `${who} left the game.`;
    case 'stalemate':
      return 'Stalemate: no legal moves left.';
    case 'insufficient_material':
      return 'Not enough pieces left to checkmate.';
    case 'threefold_repetition':
      return 'The same position came up three times.';
    case 'fifty_move_rule':
      return '50 moves without a capture or a pawn move.';
    case 'draw_agreed':
      return 'Both players agreed.';
    case 'aborted':
      // A bot game with no result (#61). Live games say why; saved ones keep the reason alone.
      if (result.abortedBecause === 'engine_failure')
        return "The computer had a problem, so this game won't count.";
      if (result.abortedBecause === 'no_first_move')
        return "The opening move wasn't played in time, so this game won't count.";
      return "This game won't count.";
  }
}

/** True if the last move gave check (its SAN ends with "+"; "#" is checkmate). */
export function isCheck(game: GameView): boolean {
  return game.status === 'active' && (game.moves.at(-1)?.san.endsWith('+') ?? false);
}

/** True if your king is in check (the opponent's last move gave check; it's your move). */
export function youAreInCheck(game: GameView, yourColor: Color): boolean {
  return isCheck(game) && game.turn === yourColor;
}

/** The line above the board. */
export function statusText(game: GameView, yourColor: Color): string {
  if (game.status === 'waiting') return 'Waiting for an opponent. Send them the link.';
  if (game.status === 'finished' && game.result) {
    return `${resultHeadline(game.result, yourColor)}. ${resultReason(game.result, yourColor)}`;
  }
  if (youAreInCheck(game, yourColor)) return 'Check! Your king is attacked. Your move.';
  // The player who gave check just sees whose move it is: the warning is for the one in check.
  return game.turn === yourColor ? 'Your move.' : `${colorName(game.turn)} to move.`;
}

/** Headline of the game-over panel: "You won", "You lost", "Draw", … */
export function resultHeadline(result: GameResult, yourColor: Color): string {
  if (result.reason === 'aborted') return 'Game aborted';
  if (result.winner === null) return 'Draw';
  return result.winner === yourColor ? 'You won' : 'You lost';
}

/**
 * The line above the board for a spectator (backend #201): whose move it is, or the result,
 * by colour. Never "you".
 */
export function spectatorStatusText(game: GameView): string {
  if (game.status === 'waiting') return 'Waiting for an opponent.';
  if (game.status === 'finished' && game.result) {
    return `${spectatorHeadline(game.result)}. ${resultReason(game.result, null)}`;
  }
  const check = isCheck(game) ? ' Check!' : '';
  return `${colorName(game.turn)} to move.${check}`;
}

/** "White won", "Black won", "Draw", "Game aborted". */
export function spectatorHeadline(result: GameResult): string {
  if (result.reason === 'aborted') return 'Game aborted';
  if (result.winner === null) return 'Draw';
  return `${colorName(result.winner)} won`;
}

/** "10 min", "3 min + 2 s". */
export function timeControlText({ initialMs, incrementMs }: TimeControl): string {
  const minutes = `${Math.round(initialMs / 60_000)} min`;
  return incrementMs > 0 ? `${minutes} + ${incrementMs / 1000} s` : minutes;
}
