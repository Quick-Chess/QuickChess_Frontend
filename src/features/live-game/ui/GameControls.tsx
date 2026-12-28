/**
 * The draw buttons (offer, accept, decline) of a game between people. Games against the
 * computer have none (#171; the server refuses them, backend #185): LiveGame leaves them out.
 */
import type { Socket } from '../hooks/useOneShotActions.ts';
import { type Color, type GameView } from '../../../entities/game/index.ts';
import { Button } from '../../../shared/ui/index.ts';

export function DrawControls({
  game,
  yourColor,
  socket,
  connected,
}: {
  game: GameView;
  yourColor: Color;
  socket: Socket;
  /** Until the server accepts the connection ('authenticated', #141) nothing can be sent. */
  connected: boolean;
}) {
  if (game.drawOffer === yourColor) {
    return (
      <p role="status" className="text-sm text-stone-400">
        You offered a draw. Waiting for an answer…
      </p>
    );
  }
  if (game.drawOffer !== null) {
    return (
      <div className="flex flex-wrap items-center gap-2 rounded-control bg-panel px-3 py-2">
        <span className="text-sm">Your opponent offers a draw.</span>
        <Button variant="primary" size="sm" onClick={socket.acceptDraw} disabled={!connected}>
          Accept
        </Button>
        <Button size="sm" onClick={socket.declineDraw} disabled={!connected}>
          Decline
        </Button>
      </div>
    );
  }
  // The server refuses a draw before the first move (DRAW_TOO_EARLY); say so up front.
  const tooEarly = game.moves.length === 0;
  return (
    <Button
      size="sm"
      onClick={socket.offerDraw}
      disabled={tooEarly || socket.waitingFor.offerDraw || !connected}
      title={tooEarly ? 'A draw can be offered after the first move' : undefined}
      className="mr-2"
    >
      Offer draw
    </Button>
  );
}
