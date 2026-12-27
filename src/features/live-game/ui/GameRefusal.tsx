/**
 * A game you may not open (Quick-Chess/QuickChess_Backend#201): someone else's private game
 * (403 GAME_PRIVATE, or the socket's 4403), or a public game with as many spectators as it
 * takes (4430), or a private game whose seat someone else took first (#222). Final: nothing
 * retries.
 */
import { Link } from 'react-router';
import { Alert, buttonClassName } from '../../../shared/ui/index.ts';

const MESSAGES = {
  private: 'This game is private.',
  full: 'This game has as many spectators as it can take. Try again later.',
  /** A private game whose seat someone else took first (backend #222: GAME_FULL, then 4403). */
  taken: 'Someone just took the seat. This game is private, so it can’t be watched.',
} as const;

export function GameRefusal({ gameId, kind }: { gameId: string; kind: keyof typeof MESSAGES }) {
  return (
    <section className="space-y-4">
      <h1 className="text-2xl font-semibold">
        Game <span className="font-mono">{gameId}</span>
      </h1>
      <Alert tone={kind === 'private' ? 'neutral' : 'warning'} small={false} announce="urgent">
        {MESSAGES[kind]}
      </Alert>
      <Link to="/lobby" className={buttonClassName({ variant: 'primary' })}>
        Go to the lobby
      </Link>
    </section>
  );
}
