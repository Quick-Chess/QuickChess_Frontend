/**
 * What the server offers someone who isn't one of the game's players, once connected
 * (Quick-Chess/QuickChess_Backend#222): its empty seat (and watching, when the game is public), or
 * watching a public game being played. Shown when the person hasn't chosen yet on this
 * connection, or their choice is no longer offered (someone else just took the seat). Nobody is
 * seated or watching until they press a button.
 */
import type { ReactNode } from 'react';
import { Link } from 'react-router';
import { Alert, Button, buttonClassName, Card } from '../../../shared/ui/index.ts';
import type { SocketOffer } from '../socket/useGameSocket.ts';

export function SeatOffer(props: {
  gameId: string;
  offer: SocketOffer;
  /** E.g. "Someone just took the seat. You can still watch." */
  notice?: string;
  /** About the game, when the page knows it (e.g. who plays). */
  children?: ReactNode;
  onJoin(): void;
  onWatch(): void;
}) {
  const { offer } = props;
  const canJoin = offer.kind === 'join';
  // A free seat is offered alone (#204): watching a waiting game is the Spectate list's path.
  const canWatch = offer.kind === 'watch';
  return (
    <section className="mx-auto max-w-md space-y-4">
      <h1 className="text-2xl font-semibold">
        Game <span className="font-mono">{props.gameId}</span>
      </h1>
      <Card title={canJoin ? 'Join this game?' : 'Watch this game?'}>
        <p>
          {canJoin
            ? 'Its seat is free: join to play.'
            : 'Both seats are taken. You can watch it as a spectator.'}
        </p>
        {props.children}
        <Alert tone="warning">{props.notice}</Alert>
        <div className="flex flex-wrap gap-2">
          {canJoin && (
            <Button variant="primary" onClick={props.onJoin}>
              Join as player
            </Button>
          )}
          {canWatch && (
            <Button variant={canJoin ? 'secondary' : 'primary'} onClick={props.onWatch}>
              Watch
            </Button>
          )}
          <Link to="/lobby" className={buttonClassName()}>
            Back to lobby
          </Link>
        </div>
      </Card>
    </section>
  );
}
