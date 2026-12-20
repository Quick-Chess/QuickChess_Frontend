import { useEffect, useRef, useState } from 'react';
import { useBlocker } from 'react-router';
import { gamesApi } from '../../entities/game/index.ts';
import { ApiError } from '../../shared/api/index.ts';
import { Alert, AlertDialog } from '../../shared/ui/index.ts';

type Mode = 'waiting' | 'active';

/**
 * Leaving a game's page inside the app (the browser's or the phone's Back, a link, the logo)
 * asks first, while there is something to lose. One guard for both cases: React Router allows
 * one blocker at a time.
 *
 * - **Waiting for an opponent:** "Cancel game and leave" cancels the game on the server
 *   (DELETE /games/:id, so the shared link stops working) and then leaves; "Stay and wait" stays.
 * - **Being played** (GitHub issue #74): "Leave the game? If you're not back within 1 minute,
 *   you lose." "Stay" is the safe default (focused first); "Leave" leaves: the connection
 *   closes and the server's 1-minute away rule starts.
 *
 * If the game changes while the question is open (the opponent joined, the game ended), the
 * question no longer fits: it closes and the player stays.
 *
 * Closing the tab or reloading can't show this (browsers only allow their own generic prompt).
 */
export function LeaveGameGuard(props: { gameId: string; waiting: boolean; active: boolean }) {
  const { gameId, waiting, active } = props;
  const mode: Mode | undefined = waiting ? 'waiting' : active ? 'active' : undefined;
  const blocker = useBlocker(
    ({ currentLocation, nextLocation }) =>
      mode !== undefined && currentLocation.pathname !== nextLocation.pathname,
  );
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string>();

  // The mode the question was asked in.
  const askedIn = useRef<Mode | undefined>(undefined);
  useEffect(() => {
    if (blocker.state !== 'blocked') {
      askedIn.current = undefined;
      return;
    }
    askedIn.current ??= mode;
    if (askedIn.current !== mode) blocker.reset(); // the game changed: stay
  }, [mode, blocker]);

  if (blocker.state !== 'blocked' || mode === undefined) return null;

  function stay() {
    setProblem(undefined);
    blocker.reset?.();
  }

  if (mode === 'active') {
    return (
      <AlertDialog
        open
        title="Leave the game?"
        description="If you're not back within 1 minute, you lose."
        cancelLabel="Stay"
        confirmLabel="Leave"
        onClose={stay}
        onConfirm={() => blocker.proceed?.()}
      />
    );
  }

  async function cancelAndLeave() {
    setBusy(true);
    setProblem(undefined);
    try {
      await gamesApi.cancel(gameId);
      blocker.proceed?.();
    } catch (error) {
      if (error instanceof ApiError && error.code === 'GAME_NOT_FOUND') {
        blocker.proceed?.(); // already gone: nothing to cancel
      } else if (error instanceof ApiError && error.code === 'GAME_NOT_WAITING') {
        blocker.reset?.(); // the opponent has just joined: stay and play
      } else {
        setProblem('Could not cancel the game. Check your connection and try again.');
      }
    } finally {
      setBusy(false);
    }
  }

  return (
    <AlertDialog
      open
      title="Leave and cancel this game?"
      description="Nobody has joined yet. If you leave now, the game is cancelled and the link you shared will stop working."
      cancelLabel="Stay and wait"
      confirmLabel="Cancel game and leave"
      busyLabel="Cancelling…"
      busy={busy}
      onClose={stay}
      onConfirm={() => void cancelAndLeave()}
    >
      <Alert tone="error">{problem}</Alert>
    </AlertDialog>
  );
}
