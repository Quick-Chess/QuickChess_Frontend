/**
 * Pressing Play (Quick-Chess/QuickChess_Backend#242): POST /games/play, then the game page with the
 * answer (so it doesn't ask again, joinedGameState): matched (the game is on) or a new search (the
 * page shows "Searching for an opponent…"). The lobby's Play card and "Try again" after a search
 * found nobody both use it.
 *
 * - **One request per click:** a second click before the answer is ignored.
 * - **Refusals:** GAME_IN_PROGRESS (you have a game, backend #175) keeps it for the popup that leads
 *   there; RATE_LIMITED says to wait; anything else (TOO_MANY_LIVE_GAMES…) shows its message. A
 *   rejected session is reported, and the session sends you to the login screen.
 */
import { useRef, useState } from 'react';
import { useNavigate } from 'react-router';
import {
  gameInProgress,
  gamesApi,
  joinedGameState,
  type GameInProgress,
} from '../../../entities/game/index.ts';
import { ApiError, isSessionRejected, reportSessionRejected } from '../../../shared/api/index.ts';
import { toUserMessage } from '../../../shared/lib/errors.ts';

export function usePlay() {
  const navigate = useNavigate();
  const [starting, setStarting] = useState(false);
  const [error, setError] = useState<string>();
  const [yourGame, setYourGame] = useState<GameInProgress>();
  const sending = useRef(false);

  async function play() {
    if (sending.current) return;
    sending.current = true;
    setStarting(true);
    setError(undefined);
    try {
      const game = await gamesApi.play();
      navigate(`/game/${game.gameId}`, { state: joinedGameState(game.gameId, game) });
    } catch (caught) {
      setStarting(false);
      if (isSessionRejected(caught)) {
        reportSessionRejected(caught); // the session sends you to the login screen
        return;
      }
      if (gameInProgress(caught)) setYourGame(gameInProgress(caught));
      else if (caught instanceof ApiError && caught.code === 'RATE_LIMITED') {
        setError('You pressed Play too often. Wait a minute and try again.');
      } else setError(toUserMessage(caught));
    } finally {
      sending.current = false;
    }
  }

  return {
    play: () => void play(),
    starting,
    error,
    /** Refused because you have a game: for GameInProgressDialog. */
    yourGame,
    closeYourGame: () => setYourGame(undefined),
  };
}

export type PlayStart = ReturnType<typeof usePlay>;
