import { useEffect, useRef, useState } from 'react';
import { useBlocker, useNavigate, type Location } from 'react-router';
import { gamesApi } from '../../../entities/game/index.ts';
import { ApiError } from '../../../shared/api/index.ts';
import { Alert, AlertDialog } from '../../../shared/ui/index.ts';

type Mode = 'waiting' | 'active';

/**
 * Leaving a game's page inside the app (the browser's or the phone's Back, a link, the logo)
 * asks first, while there is something to lose. One guard for both cases: React Router allows
 * one blocker at a time.
 *
 * - **A Play search** (backend #242): "Stop searching?", "Stop and leave" cancels it the same way.
 * - **Waiting for an opponent:** "Cancel game and leave" cancels the game on the server
 *   (DELETE /games/:id, so the shared link stops working) and then leaves; "Stay and wait" stays.
 * - **Being played** (GitHub issue #74): "Leave the game? If you're not back within 1 minute,
 *   you lose." "Stay" is the safe default (focused first); "Leave" leaves: the connection
 *   closes and the server's 1-minute away rule starts.
 *
 * If the game changes while the question is open (the opponent joined, the game ended), the
 * question no longer fits: it closes and the player stays. Not while a cancel is under way: the
 * backend closes the game's socket (4000) while it handles the cancel, so the game "ends" just
 * before the cancel's answer arrives (GitHub issue #142); the page then still goes on.
 *
 * Closing the tab or reloading can't show this (browsers only allow their own generic prompt).
 */
export function LeaveGameGuard(props: {
  gameId: string;
  waiting: boolean;
  active: boolean;
  /** How long you may be away: "1 minute" (default), "5 minutes" against the computer. */
  awayLimit?: string;
  /** Against the computer (#131): also say that your clock keeps running while you're away. */
  clockRuns?: boolean;
  /** A Play search (backend #242): leaving ends it (the server does too, when the page goes). */
  search?: boolean;
}) {
  const { gameId, waiting, active, awayLimit = '1 minute', clockRuns = false } = props;
  const { search = false } = props;
  const mode: Mode | undefined = waiting ? 'waiting' : active ? 'active' : undefined;
  const blocker = useBlocker(
    ({ currentLocation, nextLocation }) =>
      mode !== undefined && currentLocation.pathname !== nextLocation.pathname,
  );
  const navigate = useNavigate();
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string>();
  // Set while "Cancel game and leave" waits for the server; the latest blocker, for after it.
  const cancelling = useRef(false);
  const latestBlocker = useRef(blocker);
  useEffect(() => {
    latestBlocker.current = blocker;
  });

  // The mode the question was asked in.
  const askedIn = useRef<Mode | undefined>(undefined);
  useEffect(() => {
    if (blocker.state !== 'blocked') {
      askedIn.current = undefined;
      return;
    }
    askedIn.current ??= mode;
    if (askedIn.current !== mode && !cancelling.current) blocker.reset(); // the game changed: stay
    // `busy`: checked again when a cancel ends without leaving (it failed, the game ended meanwhile).
  }, [mode, blocker, busy]);

  if (blocker.state !== 'blocked') return null;
  // The game ended meanwhile; the dialog stays only while its cancel is under way.
  if (mode === undefined && !busy) return null;

  function stay() {
    setProblem(undefined);
    blocker.reset?.();
  }

  if (mode === 'active') {
    return (
      <AlertDialog
        open
        title="Leave the game?"
        description={`If you're not back within ${awayLimit}, you lose.${
          clockRuns ? ' Your clock keeps running while you are away.' : ''
        }`}
        cancelLabel="Stay"
        confirmLabel="Leave"
        onClose={stay}
        onConfirm={() => blocker.proceed?.()}
      />
    );
  }

  /** Go where the player was heading, whether or not the blocker is still holding it. */
  function leave(target: Location | undefined) {
    const latest = latestBlocker.current;
    if (latest.state === 'blocked') latest.proceed();
    else if (target) void navigate(target);
  }

  async function cancelAndLeave() {
    const target = blocker.location;
    cancelling.current = true;
    setBusy(true);
    setProblem(undefined);
    try {
      await gamesApi.cancel(gameId);
      leave(target);
    } catch (error) {
      if (error instanceof ApiError && error.code === 'GAME_NOT_FOUND') {
        leave(target); // already gone: nothing to cancel
      } else if (error instanceof ApiError && error.code === 'GAME_NOT_WAITING') {
        latestBlocker.current.reset?.(); // the opponent has just joined: stay and play
      } else {
        setProblem('Could not cancel the game. Check your connection and try again.');
      }
    } finally {
      cancelling.current = false;
      setBusy(false);
    }
  }

  return (
    <AlertDialog
      open
      title={search ? 'Stop searching?' : 'Leave and cancel this game?'}
      description={
        search
          ? 'No opponent yet. If you leave now, the search ends.'
          : 'Nobody has joined yet. If you leave now, the game is cancelled and the link you shared will stop working.'
      }
      cancelLabel={search ? 'Keep searching' : 'Stay and wait'}
      confirmLabel={search ? 'Stop and leave' : 'Cancel game and leave'}
      busyLabel="Cancelling…"
      busy={busy}
      onClose={stay}
      onConfirm={() => void cancelAndLeave()}
    >
      <Alert tone="error">{problem}</Alert>
    </AlertDialog>
  );
}
