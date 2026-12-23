/** The draw and rematch buttons (offer, accept, decline) of the live game. */
import { Link } from 'react-router';
import type { Socket } from '../hooks/useOneShotActions.ts';
import { type Color, type GameView } from '../../../entities/game/index.ts';
import { Button, buttonClassName } from '../../../shared/ui/index.ts';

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
      <Link
        to={`/past-games/${encodeURIComponent(game.gameId)}`}
        className={buttonClassName({ size: 'sm' })}
      >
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
        <Button variant="primary" size="sm" onClick={socket.acceptRematch}>
          Accept
        </Button>
        <Button size="sm" onClick={socket.declineRematch}>
          Decline
        </Button>
      </div>
    );
  }
  return (
    <>
      {declinedBy && declinedBy !== yourColor && (
        <p className="text-sm text-stone-400">Your opponent declined the rematch.</p>
      )}
      <Button
        variant="success"
        onClick={socket.offerRematch}
        disabled={socket.waitingFor.offerRematch}
      >
        ⟳ Rematch
      </Button>
    </>
  );
}

export function DrawControls({
  game,
  yourColor,
  socket,
  botName,
  blockedPlies = 0,
  declinedNow = false,
}: {
  game: GameView;
  yourColor: Color;
  socket: Socket;
  /** A game against the computer (#60): it answers offers itself. */
  botName?: string;
  /** Plies until the computer considers another offer (it declined one): Offer draw waits. */
  blockedPlies?: number;
  /** The computer has just declined (no move since). */
  declinedNow?: boolean;
}) {
  if (game.drawOffer === yourColor) {
    return (
      <p role="status" className="text-sm text-stone-400">
        {botName ? `${botName} is considering…` : 'You offered a draw. Waiting for an answer…'}
      </p>
    );
  }
  if (game.drawOffer !== null) {
    return (
      <div className="flex flex-wrap items-center gap-2 rounded-control bg-panel px-3 py-2">
        <span className="text-sm">Your opponent offers a draw.</span>
        <Button variant="primary" size="sm" onClick={socket.acceptDraw}>
          Accept
        </Button>
        <Button size="sm" onClick={socket.declineDraw}>
          Decline
        </Button>
      </div>
    );
  }
  // The server refuses a draw before the first move (DRAW_TOO_EARLY); say so up front.
  const tooEarly = game.moves.length === 0;
  // The computer declined: it would decline again at once for 5 moves (10 plies).
  const movesToWait = Math.ceil(blockedPlies / 2);
  const blocked = blockedPlies > 0;
  const reason = tooEarly
    ? 'A draw can be offered after the first move'
    : blocked
      ? `${botName ?? 'Your opponent'} declined your last offer. You can offer again in ${movesToWait} ${movesToWait === 1 ? 'move' : 'moves'}.`
      : undefined;
  return (
    <>
      {declinedNow && botName && (
        <p role="status" className="text-sm text-stone-300">
          {botName} declined the draw.
        </p>
      )}
      <Button
        size="sm"
        onClick={socket.offerDraw}
        disabled={tooEarly || blocked || socket.waitingFor.offerDraw}
        title={reason}
        aria-description={blocked ? reason : undefined}
        className="mr-2"
      >
        Offer draw
      </Button>
    </>
  );
}
