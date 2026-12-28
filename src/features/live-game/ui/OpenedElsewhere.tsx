/**
 * This game is open on another device or tab now (Quick-Chess/QuickChess_Backend#220): the server
 * keeps one connection per user per game, so opening it elsewhere took it over and closed this
 * one with 4410. Final: nothing reconnects by itself, or the two would keep taking the game from
 * each other. "Play here" (or "Watch here") takes it back on purpose: a new connection, which
 * closes the other one in turn.
 *
 * After a sign-in on another device this device's session is gone: taking it back then ends at
 * the login screen ("You signed in on another device"), as any reconnect would.
 */
import { Link } from 'react-router';
import { Alert, Button, buttonClassName } from '../../../shared/ui/index.ts';

export function OpenedElsewhere(props: {
  gameId: string;
  /** Watching (a spectator) rather than playing: only the wording changes. */
  watching: boolean;
  /** Connect again here: this device or tab takes the game back. */
  onUseHere(): void;
}) {
  const { gameId, watching } = props;
  return (
    <section className="space-y-4">
      <h1 className="text-2xl font-semibold">
        Game <span className="font-mono">{gameId}</span>
      </h1>
      <Alert tone="neutral" small={false} announce="urgent">
        This game is open on another device or tab. It is {watching ? 'watched' : 'played'} there
        now.
      </Alert>
      <div className="flex flex-wrap gap-2">
        <Button variant="primary" onClick={props.onUseHere}>
          {watching ? 'Watch here' : 'Play here'}
        </Button>
        <Link to="/lobby" className={buttonClassName()}>
          Go to the lobby
        </Link>
      </div>
    </section>
  );
}
