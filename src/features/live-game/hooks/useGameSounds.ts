import { useEffect, useRef } from 'react';
import { feedback } from '../../../shared/lib/feedback.ts';
import { type Color, type GameView } from '../../../entities/game/index.ts';

/**
 * Sound and vibration (feedback.ts, #73) for each change from the server: a move, a capture, a check, the opponent
 * joining, the end. Nothing plays for the state the page opened with.
 */
export function useGameSounds(game: GameView, yourColor: Color) {
  const opponent: Color = yourColor === 'white' ? 'black' : 'white';
  const current = {
    moves: game.moves.length,
    status: game.status,
    // The opponent offers a rematch: a short "attention" sound.
    opponentAsks: game.rematch.offeredBy === opponent,
  };
  const seen = useRef(current);
  useEffect(() => {
    const before = seen.current;
    seen.current = current;

    if (current.opponentAsks && !before.opponentAsks) {
      feedback.start();
    } else if (game.status === 'finished' && before.status !== 'finished') {
      const winner = game.result?.winner ?? null;
      feedback.end(winner === null ? 'draw' : winner === yourColor ? 'win' : 'loss');
    } else if (game.status === 'active' && before.status === 'waiting') {
      feedback.start();
    } else if (game.moves.length > before.moves) {
      const san = game.moves.at(-1)?.san ?? '';
      if (san.endsWith('+') || san.endsWith('#')) feedback.check();
      else if (san.includes('x')) feedback.capture();
      else feedback.move();
    }
  });
}
