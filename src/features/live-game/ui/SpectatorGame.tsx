/**
 * Watching a public game live (Quick-Chess/QuickChess_Backend#201): the board, both players and
 * their clocks, kept up to date over the game's connection, read-only.
 *
 * - **No game actions** and no analysis: those are the players' own. Nothing is ever sent.
 * - **The board** starts with White at the bottom; Flip board turns it.
 * - **No joining from here** (frontend #203, backend #243): watching is its own path, and a
 *   spectator never takes the empty seat. A waiting game says so.
 * - **Away players**: the server's `presence` (both players, backend #220) as it arrives, else
 *   the state (`disconnectMsLeft`).
 */
import { useState } from 'react';
import { Link } from 'react-router';
import {
  clockMsLeft,
  disconnectMsLeft,
  firstMoveMsLeft,
  GameBoard,
  spectatorStatusText,
  useNow,
  VisibilityBadge,
  WatchingCount,
  type Color,
} from '../../../entities/game/index.ts';
import { Alert, Button, buttonClassName, Card } from '../../../shared/ui/index.ts';
import type { SignOutReason } from '../../auth/index.ts';
import { isFinalStatus, type GameSnapshot, type GameSocket } from '../socket/useGameSocket.ts';
import { ConnectionBadge } from './GameHeaderButtons.tsx';
import { PlayerBar } from './PlayerBar.tsx';

const other = (color: Color): Color => (color === 'white' ? 'black' : 'white');
const colorName = (color: Color) => (color === 'white' ? 'White' : 'Black');
const seconds = (ms: number) => Math.ceil(ms / 1000);

export function SpectatorGame(props: {
  gameId: string;
  socket: GameSocket;
  snapshot: GameSnapshot;
  /** Said once on opening, e.g. "Someone just took the seat" after a lost race to join. */
  notice?: string;
  onAuthFailed(reason?: SignOutReason): void;
}) {
  const { socket, snapshot } = props;
  const { game, receivedAt } = snapshot;
  const [bottom, setBottom] = useState<Color>('white');
  const now = useNow(game.status === 'active');
  // Ended for good (the game left memory, too many tabs, …): nothing more will arrive.
  const connectionOver = isFinalStatus(socket.status);

  const bar = (color: Color) => {
    const isBot = game.bot?.color === color;
    return (
      <PlayerBar
        player={game[color]}
        color={color}
        ms={clockMsLeft(game, color, receivedAt, now)}
        running={game.clock.running === color}
        connected={socket.playersConnected?.[color] ?? game.disconnectMsLeft[color] === null}
        showPresence={!isBot && game.status === 'active'}
        bot={isBot && game.bot ? game.bot : undefined}
      />
    );
  };
  const last = game.moves.at(-1);
  const firstMoveLeft = firstMoveMsLeft(game, receivedAt, now);
  const closedWhileWaiting = socket.status === 'ended' && game.status === 'waiting';

  // Cancelled by its creator, or they left, before anyone joined (#210): nothing is left to watch,
  // so the board goes away at once, the same moment the players' page leaves.
  if (closedWhileWaiting) return <ClosedWhileWaiting gameId={game.gameId} />;

  return (
    <section className="grid gap-4 sm:gap-6 md:grid-cols-[minmax(0,560px)_minmax(0,1fr)] short-landscape:grid-cols-[auto_minmax(0,1fr)]">
      <div className="space-y-3 short-landscape:w-[calc(100dvh-9rem)] short-landscape:min-w-56">
        {bar(other(bottom))}
        <GameBoard
          fen={game.fen}
          orientation={bottom}
          canMoveAs={null}
          lastMove={last && { from: last.from, to: last.to }}
          onMove={() => undefined}
        />
        {bar(bottom)}
        {(['white', 'black'] as const).map((color) => {
          const left = disconnectMsLeft(game, color, receivedAt, now);
          return (
            left !== undefined && (
              <Alert key={color} tone="warning">
                {`${colorName(color)} disconnected. Waiting for them to reconnect… (${seconds(left)} s)`}
              </Alert>
            )
          );
        })}
      </div>

      <div className="space-y-4">
        <div className="flex flex-wrap items-center gap-3">
          <h1 className="text-xl font-semibold">
            Game <span className="font-mono">{game.gameId}</span>
          </h1>
          <VisibilityBadge visibility={game.visibility} />
          <ConnectionBadge status={socket.status} />
        </div>
        <p className="flex flex-wrap items-center gap-2 text-sm text-ink-muted">
          You’re watching this game. <WatchingCount count={socket.spectators} />
        </p>

        <Alert
          announce={false}
          small={false}
          tone={game.status === 'finished' ? 'warning' : 'neutral'}
        >
          {spectatorStatusText(game)}
        </Alert>
        {props.notice && <Alert tone="warning">{props.notice}</Alert>}

        {game.status === 'active' && game.drawOffer && (
          <p className="text-sm text-ink-muted">{colorName(game.drawOffer)} offered a draw.</p>
        )}
        {firstMoveLeft !== undefined && (
          <p className="text-sm text-amber-300">
            {colorName(game.turn)} must make their first move within {seconds(firstMoveLeft)} s.
          </p>
        )}

        {game.status === 'waiting' && (
          <p className="text-sm text-ink-muted">
            Waiting for an opponent. You’ll see the game as soon as it starts.
          </p>
        )}

        <div className="flex flex-wrap items-center gap-2">
          <Button size="sm" onClick={() => setBottom(other(bottom))}>
            Flip board
          </Button>
          {(game.status === 'finished' || connectionOver) && (
            <Link to="/lobby" className="text-accent-strong underline">
              Back to lobby
            </Link>
          )}
        </div>

        {socket.status === 'limited' && (
          <Alert tone="danger">
            Too many open tabs or actions. Wait a moment and reload the page.
          </Alert>
        )}
        {socket.status === 'outdated' && (
          <Alert tone="danger">
            This version of the app is too old. Update it to keep watching.
          </Alert>
        )}
      </div>
    </section>
  );
}

/** The game you watched was closed before it started (#210). */
function ClosedWhileWaiting({ gameId }: { gameId: string }) {
  return (
    <section className="mx-auto max-w-md space-y-4">
      <h1 className="text-2xl font-semibold">
        Game <span className="font-mono">{gameId}</span>
      </h1>
      <Card title="This game was closed">
        <Alert tone="warning" small={false}>
          It was cancelled, or its player left, before anyone joined.
        </Alert>
        <div className="flex flex-wrap gap-2">
          <Link to="/spectate" className={buttonClassName({ variant: 'primary' })}>
            Back to Spectate
          </Link>
          <Link to="/lobby" className={buttonClassName()}>
            Back to lobby
          </Link>
        </div>
      </Card>
    </section>
  );
}
