/**
 * Watching a public game live (Quick-Chess/QuickChess_Backend#201): the board, both players and
 * their clocks, kept up to date over the game's connection, read-only.
 *
 * - **No game actions** and no analysis: those are the players' own. Nothing is ever sent.
 * - **The board** starts with White at the bottom; Flip board turns it.
 * - **Join as player** while a seat is empty: the same connection becomes a player's (the server
 *   switches it, no reconnect); GameSession.tsx then shows the player's view. If someone else
 *   was faster: "Someone just took the seat", and you keep watching.
 * - **Away players**: the server's `presence` (both players, backend #220) as it arrives, else
 *   the state (`disconnectMsLeft`).
 */
import { useState } from 'react';
import { Link } from 'react-router';
import {
  clockMsLeft,
  disconnectMsLeft,
  firstMoveMsLeft,
  gamesApi,
  GameBoard,
  spectatorStatusText,
  useNow,
  VisibilityBadge,
  WatchingCount,
  type Color,
} from '../../../entities/game/index.ts';
import { ApiError, isSessionRejected } from '../../../shared/api/index.ts';
import { toUserMessage } from '../../../shared/lib/errors.ts';
import { Alert, Button } from '../../../shared/ui/index.ts';
import { signOutReasonOf, type SignOutReason } from '../../auth/index.ts';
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
  const { socket, snapshot, gameId } = props;
  const { game, receivedAt } = snapshot;
  const [bottom, setBottom] = useState<Color>('white');
  const now = useNow(game.status === 'active');
  // Ended for good (the game left memory, too many tabs, …): nothing more will arrive.
  const connectionOver = isFinalStatus(socket.status);

  const emptySeat = game.white === null || game.black === null;
  const canJoin = game.status === 'waiting' && emptySeat && !connectionOver;
  const join = useJoinFromWatching(gameId, props.onAuthFailed);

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
          {closedWhileWaiting
            ? 'This game was closed before anyone joined.'
            : spectatorStatusText(game)}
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

        {canJoin && (
          <div className="space-y-2">
            <Button variant="primary" busy={join.busy} onClick={() => void join.run()}>
              {join.busy ? 'Joining…' : 'Join as player'}
            </Button>
            <Alert tone={join.lostRace ? 'warning' : 'error'}>{join.message}</Alert>
          </div>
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

/**
 * Join as player from the spectator view. Success needs nothing here: the server switches this
 * connection to a player's, and its next state (with your colour) brings the player's view.
 */
function useJoinFromWatching(gameId: string, onAuthFailed: (reason?: SignOutReason) => void) {
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string>();
  const [lostRace, setLostRace] = useState(false);
  async function run() {
    setBusy(true);
    setMessage(undefined);
    try {
      await gamesApi.join(gameId);
      // Stays "Joining…" until the player's state arrives on the connection.
    } catch (error) {
      setBusy(false);
      if (isSessionRejected(error)) {
        onAuthFailed(signOutReasonOf(error));
        return;
      }
      const full = error instanceof ApiError && error.code === 'GAME_FULL';
      setLostRace(full);
      setMessage(
        full ? 'Someone just took the seat. You’re still watching.' : toUserMessage(error),
      );
    }
  }
  return { busy, message, lostRace, run };
}
