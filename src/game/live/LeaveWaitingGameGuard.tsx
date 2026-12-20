import { useEffect, useState } from 'react';
import { useBlocker } from 'react-router';
import { gamesApi } from '../../entities/game/index.ts';
import { ApiError } from '../../shared/api/index.ts';
import { Alert, AlertDialog } from '../../shared/ui/index.ts';

/**
 * While your game waits for an opponent, leaving the page in the app (the browser's Back
 * button, a link, the logo) asks first. "Cancel game and leave" cancels the game on the server
 * (DELETE /games/:id, so the shared link stops working) and then leaves; "Stay" stays.
 *
 * Closing the tab or reloading can't show this (browsers only allow their own generic
 * prompt); the server removes such a game 1 minute after the creator's page disconnects.
 */
export function LeaveWaitingGameGuard(props: { gameId: string; waiting: boolean }) {
  const { gameId, waiting } = props;
  const blocker = useBlocker(
    ({ currentLocation, nextLocation }) =>
      waiting && currentLocation.pathname !== nextLocation.pathname,
  );
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string>();

  // The opponent joined while the question was open: nothing to cancel any more.
  useEffect(() => {
    if (!waiting && blocker.state === 'blocked') blocker.reset();
  }, [waiting, blocker]);

  if (blocker.state !== 'blocked') return null;

  function stay() {
    setProblem(undefined);
    blocker.reset?.();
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
