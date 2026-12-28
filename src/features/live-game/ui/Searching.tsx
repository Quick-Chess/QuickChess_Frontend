/**
 * A Play search (Quick-Chess/QuickChess_Backend#242), on the game page while nobody has been
 * matched yet: no board, a countdown of the time left to find someone, and "Cancel search" once
 * the connection is in (frontend #202). When someone is matched, the server's next state is the
 * game itself and LiveGame shows the board.
 *
 * SearchEnded: the search is over without a game: nobody found in time (4001), or it was lost
 * (the connection dropped: the server ends a search at once when its page goes away; or it was
 * closed elsewhere). "Try again" presses Play again.
 */
import { Link } from 'react-router';
import {
  formatClock,
  GameInProgressDialog,
  searchMsLeft,
  useNow,
  type GameView,
} from '../../../entities/game/index.ts';
import { Alert, Button, buttonClassName, Spinner } from '../../../shared/ui/index.ts';
import { usePlay } from '../../play/index.ts';
import { CancelWaitingGame } from './CancelWaitingGame.tsx';

/** The server's search length (backend PLAY_SEARCH_TIMEOUT_MS default), for the message. */
const SEARCH_MINUTES = 5;

export function Searching(props: {
  game: GameView;
  receivedAt: number;
  connected: boolean;
  onCancelled(): void;
}) {
  const { game, receivedAt, connected, onCancelled } = props;
  const now = useNow(true, 250);
  const left = searchMsLeft(game, receivedAt, now);
  return (
    <section className="mx-auto max-w-md space-y-4 text-center">
      <h1 className="text-2xl font-semibold">Finding an opponent</h1>
      <p className="flex items-center justify-center gap-2">
        <Spinner />
        Searching for an opponent…
      </p>
      {left !== undefined && (
        <p className="font-mono text-lg tabular-nums" aria-live="off">
          {formatClock(Math.ceil(left / 1000) * 1000)}
        </p>
      )}
      <p className="text-sm text-ink-muted">
        Stay on this page: leaving it ends the search. Play games can be watched live and replayed
        by anyone.
      </p>
      {connected && (
        <CancelWaitingGame gameId={game.gameId} label="Cancel search" onCancelled={onCancelled} />
      )}
    </section>
  );
}

const ENDED_TEXT = {
  expired: `No opponent found in ${SEARCH_MINUTES} minutes. Try again.`,
  lost: 'The search ended: the connection was lost. Try again.',
  closed: 'The search ended.',
} as const;

export function SearchEnded({ why }: { why: keyof typeof ENDED_TEXT }) {
  const { play, starting, error, yourGame, closeYourGame } = usePlay();
  return (
    <section className="mx-auto max-w-md space-y-4">
      <h1 className="text-2xl font-semibold">No game this time</h1>
      <Alert tone="neutral" small={false} announce="urgent">
        {ENDED_TEXT[why]}
      </Alert>
      <Alert tone="error">{error}</Alert>
      <GameInProgressDialog game={yourGame} onClose={closeYourGame} />
      <div className="flex flex-wrap gap-2">
        <Button variant="primary" busy={starting} onClick={play}>
          {starting ? 'Finding a game…' : 'Try again'}
        </Button>
        <Link to="/lobby" className={buttonClassName({ variant: 'secondary' })}>
          Back to the lobby
        </Link>
      </div>
    </section>
  );
}
