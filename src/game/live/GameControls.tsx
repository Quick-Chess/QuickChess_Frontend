/** The draw and rematch buttons (offer, accept, decline) of the live game. */
import { Link } from 'react-router';
import type { Socket } from './useOneShotActions.ts';
import { type Color, type GameView } from '../../entities/game/index.ts';

const BUTTON_SMALL = 'rounded-md border border-stone-600 px-3 py-1 text-sm hover:bg-stone-700';
const BUTTON_SMALL_PRIMARY =
  'rounded-md bg-amber-500 px-3 py-1 text-sm font-semibold text-stone-900 hover:bg-amber-400';

/**
 * "Rematch": the same opponent again, colors swapped. Both screens move to the new game.
 * Possible for 1 minute after the end, while both players stay on the game page.
 */
export function RematchControls(props: {
  game: GameView;
  yourColor: Color;
  socket: Socket;
  /** The connection ended for good (e.g. 4429): rematch messages can't be sent any more. */
  connectionEnded: boolean;
}) {
  const { game, yourColor, socket, connectionEnded } = props;
  const { offeredBy, declinedBy, nextGameId, closed } = game.rematch;

  if (nextGameId) return null; // LiveGame is moving to the new game
  // The rematch window is over (1 minute passed, or a player left the game): the game left
  // server memory (the connection closes with 4000), and it is in the player's past games.
  if (closed) {
    return (
      <Link to={`/past-games/${encodeURIComponent(game.gameId)}`} className={BUTTON_SMALL}>
        View in past games
      </Link>
    );
  }
  if (connectionEnded) return null;
  if (offeredBy === yourColor) {
    return <p className="text-sm text-stone-300">Rematch offered. Waiting for your opponent…</p>;
  }
  if (offeredBy !== null) {
    return (
      <div className="flex flex-wrap items-center justify-center gap-2">
        <span className="text-sm text-amber-200">Your opponent wants a rematch.</span>
        <button type="button" onClick={socket.acceptRematch} className={BUTTON_SMALL_PRIMARY}>
          Accept
        </button>
        <button type="button" onClick={socket.declineRematch} className={BUTTON_SMALL}>
          Decline
        </button>
      </div>
    );
  }
  return (
    <>
      {declinedBy && declinedBy !== yourColor && (
        <p className="text-sm text-stone-400">Your opponent declined the rematch.</p>
      )}
      <button
        type="button"
        onClick={socket.offerRematch}
        disabled={socket.waitingFor.offerRematch}
        className="rounded-md bg-green-600 px-4 py-2 text-sm font-semibold text-white hover:bg-green-500 disabled:opacity-60"
      >
        ⟳ Rematch
      </button>
    </>
  );
}

export function DrawControls({
  game,
  yourColor,
  socket,
}: {
  game: GameView;
  yourColor: Color;
  socket: Socket;
}) {
  if (game.drawOffer === yourColor) {
    return <p className="text-sm text-stone-400">You offered a draw. Waiting for an answer…</p>;
  }
  if (game.drawOffer !== null) {
    return (
      <div className="flex flex-wrap items-center gap-2 rounded-md bg-stone-800 px-3 py-2">
        <span className="text-sm">Your opponent offers a draw.</span>
        <button
          type="button"
          onClick={socket.acceptDraw}
          className="rounded-md bg-amber-500 px-3 py-1 text-sm font-semibold text-stone-900 hover:bg-amber-400"
        >
          Accept
        </button>
        <button
          type="button"
          onClick={socket.declineDraw}
          className="rounded-md border border-stone-600 px-3 py-1 text-sm hover:bg-stone-700"
        >
          Decline
        </button>
      </div>
    );
  }
  // The server refuses a draw before the first move (DRAW_TOO_EARLY); say so up front.
  const tooEarly = game.moves.length === 0;
  return (
    <button
      type="button"
      onClick={socket.offerDraw}
      disabled={tooEarly || socket.waitingFor.offerDraw}
      title={tooEarly ? 'A draw can be offered after the first move' : undefined}
      className="mr-2 rounded-md border border-stone-600 px-3 py-1 text-sm hover:bg-stone-800 disabled:cursor-not-allowed disabled:opacity-50 disabled:hover:bg-transparent"
    >
      Offer draw
    </button>
  );
}
