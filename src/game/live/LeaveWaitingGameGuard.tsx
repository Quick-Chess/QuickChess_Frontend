import { useEffect, useState } from 'react';
import { useBlocker } from 'react-router';
import { gamesApi } from '../../entities/game/index.ts';
import { ApiError } from '../../shared/api/index.ts';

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
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
      <div
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="leave-title"
        aria-describedby="leave-text"
        className="w-full max-w-sm space-y-4 rounded-xl border border-stone-700 bg-stone-900 p-5"
      >
        <h2 id="leave-title" className="text-lg font-semibold">
          Leave and cancel this game?
        </h2>
        <p id="leave-text" className="text-sm text-stone-300">
          Nobody has joined yet. If you leave now, the game is cancelled and the link you shared
          will stop working.
        </p>
        {problem && (
          <p role="alert" className="rounded-md bg-red-950 px-3 py-2 text-sm text-red-300">
            {problem}
          </p>
        )}
        <div className="flex flex-wrap justify-end gap-2">
          <button
            type="button"
            onClick={stay}
            disabled={busy}
            className="rounded-md border border-stone-600 px-3 py-1.5 text-sm hover:bg-stone-800"
          >
            Stay and wait
          </button>
          <button
            type="button"
            onClick={() => void cancelAndLeave()}
            disabled={busy}
            className="rounded-md bg-red-700 px-3 py-1.5 text-sm font-semibold hover:bg-red-600 disabled:opacity-60"
          >
            {busy ? 'Cancelling…' : 'Cancel game and leave'}
          </button>
        </div>
      </div>
    </div>
  );
}
