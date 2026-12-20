import { useEffect, useRef } from 'react';
import { playSound } from '../sounds.ts';
import { type Color, type GameView } from '../../entities/game/index.ts';

/**
 * Plays a sound for each change from the server: a move, a capture, a check, the opponent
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
      playSound('start');
    } else if (game.status === 'finished' && before.status !== 'finished') {
      const winner = game.result?.winner ?? null;
      playSound(winner === null ? 'draw' : winner === yourColor ? 'win' : 'lose');
    } else if (game.status === 'active' && before.status === 'waiting') {
      playSound('start');
    } else if (game.moves.length > before.moves) {
      const san = game.moves.at(-1)?.san ?? '';
      playSound(san.endsWith('+') ? 'check' : san.includes('x') ? 'capture' : 'move');
    }
  });
}
