import { useState } from 'react';
import type { useGameSocket } from '../socket/useGameSocket.ts';

/** The requests whose button is disabled from the click until the server's reply. */
type OneShotAction = 'offerDraw' | 'offerRematch' | 'takeback';

/**
 * The game socket, where Offer draw and Rematch send at most one request per click: from the
 * click until the server's next reply (a new game state, or an error such as "not
 * connected"), the button is disabled (`waitingFor[action]`). Without this a double click
 * sends two requests and the second is refused (e.g. "You have already offered a draw").
 * The server still checks; this only keeps the page from asking twice.
 */
export type Socket = ReturnType<typeof useGameSocket> & {
  waitingFor: Record<OneShotAction, boolean>;
};

export function useOneShotActions(socket: ReturnType<typeof useGameSocket>): Socket {
  // performance.now() of each button's last click.
  const [clickedAt, setClickedAt] = useState<Partial<Record<OneShotAction, number>>>({});
  const lastReplyAt = Math.max(socket.snapshot.receivedAt, socket.error?.at ?? -Infinity);
  const waiting = (action: OneShotAction) => (clickedAt[action] ?? -Infinity) > lastReplyAt;

  const once = (action: OneShotAction) => () => {
    if (waiting(action)) return; // a second click before the reply: nothing sent
    setClickedAt((before) => ({ ...before, [action]: performance.now() }));
    socket[action]();
  };

  return {
    ...socket,
    offerDraw: once('offerDraw'),
    offerRematch: once('offerRematch'),
    takeback: once('takeback'),
    waitingFor: {
      offerDraw: waiting('offerDraw'),
      offerRematch: waiting('offerRematch'),
      takeback: waiting('takeback'),
    },
  };
}
