import { useState } from 'react';
import type { PlayerSocket } from '../socket/useGameSocket.ts';

/** The requests whose button is disabled from the click until the server's reply. */
type OneShotAction = 'offerDraw' | 'takeback';

/**
 * The game socket, where Offer draw and Take back send at most one request per click: from the
 * click until the server's next reply (a new game state, or an error such as "not
 * connected"), the button is disabled (`waitingFor[action]`). Without this a double click
 * sends two requests and the second is refused (e.g. "You have already offered a draw").
 * The server still checks; this only keeps the page from asking twice.
 *
 * "Next reply" is by the order of events (useGameSocket's `seq`, GitHub issue #1), not by clock
 * time: a coarse `performance.now()` could give the click and the reply the same time.
 */
export type Socket = PlayerSocket & {
  waitingFor: Record<OneShotAction, boolean>;
};

export function useOneShotActions(socket: PlayerSocket): Socket {
  // The event number (#1) when each button was last clicked.
  const [clickedSeq, setClickedSeq] = useState<Partial<Record<OneShotAction, number>>>({});
  const lastReplySeq = Math.max(socket.snapshot.seq ?? 0, socket.error?.seq ?? 0);
  const waiting = (action: OneShotAction) => (clickedSeq[action] ?? -1) >= lastReplySeq;

  const once = (action: OneShotAction) => () => {
    if (waiting(action)) return; // a second click before the reply: nothing sent
    const seq = socket.currentSeq();
    setClickedSeq((before) => ({ ...before, [action]: seq }));
    socket[action]();
  };

  return {
    ...socket,
    offerDraw: once('offerDraw'),
    takeback: once('takeback'),
    waitingFor: {
      offerDraw: waiting('offerDraw'),
      takeback: waiting('takeback'),
    },
  };
}
