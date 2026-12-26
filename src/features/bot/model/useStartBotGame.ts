/**
 * Starting a bot game, and what a refused start says (#59, #60): the setup's Start and the result
 * panel's Play again both use it, so they handle refusals the same way.
 *
 * - **One request per click:** `starting` from the click until the answer, and a second click
 *   before React re-renders is ignored too.
 * - **Refused starts** (`refusal`):
 *   - `BOT_BUSY` counts down from `Retry-After` (30 s if it's missing); retrying waits for zero;
 *   - `GAME_IN_PROGRESS` (you already have a game, against a person or the computer, waiting or
 *     being played: one game per player, backend #175) keeps that game, to go to it;
 *   - `TOO_MANY_LIVE_GAMES` (the server is full) shows the server's message, with no countdown:
 *     it has no `Retry-After`;
 *   - `BOT_UNAVAILABLE` asks for the catalogue again, so the setup and the lobby card close;
 *   - `VALIDATION_ERROR` goes next to its field (`fieldErrors`);
 *   - `429 RATE_LIMITED`: too many games started.
 * - On success `onStarted` runs (e.g. remember the settings), then the game page opens with the
 *   answer, so it doesn't join again (joinedGameState).
 */
import { useQueryClient } from '@tanstack/react-query';
import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router';
import {
  botKeys,
  gameInProgress,
  joinedGameState,
  type BotGameRequest,
} from '../../../entities/game/index.ts';
import { ApiError, isSessionRejected } from '../../../shared/api/index.ts';
import { toUserMessage } from '../../../shared/lib/errors.ts';
import { useCreateBotGame } from '../api/botQueries.ts';

/** BOT_BUSY without a Retry-After: wait this long. */
const BUSY_FALLBACK_SECONDS = 30;

export type Refusal =
  | { kind: 'busy'; retryAt: number }
  | { kind: 'in-progress'; gameId: string | undefined; message: string }
  | { kind: 'message'; message: string };

export function useStartBotGame() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const create = useCreateBotGame();
  const [refusal, setRefusal] = useState<Refusal>();
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const sending = useRef(false);
  const [now, setNow] = useSecondTicks(refusal?.kind === 'busy');

  async function start(request: BotGameRequest, onStarted?: () => void) {
    if (sending.current) return; // a second click before the first one's answer
    sending.current = true;
    setRefusal(undefined);
    setFieldErrors({});
    try {
      const game = await create.mutateAsync(request);
      onStarted?.();
      navigate(`/game/${game.gameId}`, { state: joinedGameState(game.gameId, game) });
    } catch (error) {
      // A rejected session: the query client logs out (shared/api/queryClient.ts).
      if (!isSessionRejected(error)) onRefused(error);
    } finally {
      sending.current = false;
    }
  }

  function onRefused(error: unknown) {
    const code = error instanceof ApiError ? error.code : undefined;
    if (code === 'BOT_BUSY') {
      const seconds = (error as ApiError).retryAfterSeconds ?? BUSY_FALLBACK_SECONDS;
      const at = Date.now();
      setNow(at); // the countdown starts from now, not from the last tick
      setRefusal({ kind: 'busy', retryAt: at + seconds * 1000 });
    } else if (code === 'GAME_IN_PROGRESS') {
      setRefusal({
        kind: 'in-progress',
        gameId: gameInProgress(error)?.gameId,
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
    start: (request: BotGameRequest, onStarted?: () => void) => void start(request, onStarted),
    starting: create.isPending,
    refusal,
    /** Busy and still counting down: a retry must wait. */
    mustWait: refusal?.kind === 'busy' && busySecondsLeft > 0,
    busySecondsLeft,
    fieldErrors,
  };
}

export type StartBotGame = ReturnType<typeof useStartBotGame>;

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
