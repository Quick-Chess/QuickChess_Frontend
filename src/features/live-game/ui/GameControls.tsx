/** The draw buttons (offer, accept, decline) of the live game. */
import type { Socket } from '../hooks/useOneShotActions.ts';
import { type Color, type GameView } from '../../../entities/game/index.ts';
import { Button } from '../../../shared/ui/index.ts';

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
