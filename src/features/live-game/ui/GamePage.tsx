/**
 * The game page.
 *
 * 1. Join over HTTP (POST /games/:id/join). That seats a new opponent, and is harmless for
 *    someone already in the game (the creator, a refresh), so a shared link works the same for
 *    both players. Errors (no such game, game full) are shown here. Opened from the lobby's
 *    "Join a game", the lobby has joined already and hands its answer over (router state): the
 *    game is joined only once (entities/game joinedGame.ts, #49).
 * 2. Then the live part (<LiveGame>): a WebSocket connection to this game (/ws/games/<id>).
 *    Every change (opponent joined, moves, clocks, the end) arrives by itself; no reloading.
 *    If the connection says the game isn't live (4404) or isn't yours (4403), this page shows
 *    that instead (onGone).
 *
 * The server holds only waiting and active games (Quick-Chess/QuickChess_Backend#177): a finished
 * game is read only from the database. So a game that isn't live (the join's GAME_NOT_FOUND, or
 * 4404) opens its Past games page, which says "Game not found" if it isn't one of yours.
 */
import { useCallback, useEffect, useState } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router';
import { LiveGame } from './LiveGame.tsx';
import type { GameSnapshot } from '../socket/useGameSocket.ts';
import { useSession, signOutReasonOf } from '../../auth/index.ts';
import {
  gamesApi,
  joinedGameFrom,
  pastGameLink,
  type GameWithColor,
  type PastGameState,
} from '../../../entities/game/index.ts';
import { ApiError, isSessionRejected } from '../../../shared/api/index.ts';
import { toUserMessage } from '../../../shared/lib/errors.ts';
import { Alert, Spinner } from '../../../shared/ui/index.ts';

type Load =
  | { state: 'loading' }
  | { state: 'error'; message: string; lobbyLink?: boolean }
  | { state: 'ready'; snapshot: GameSnapshot };

/**
 * A fresh page for each game id: going from one game to another (/game/A → /game/B) starts again
 * from "Opening game…", with new state, connection and sounds.
 */
export default function GameRoute() {
  const { gameId = '' } = useParams();
  return <GamePage key={gameId} gameId={gameId} />;
}

/** The join answer as the page's state. */
function ready({ yourColor, ...game }: GameWithColor): Load {
  return { state: 'ready', snapshot: { game, yourColor, receivedAt: performance.now() } };
}

function GamePage({ gameId }: { gameId: string }) {
  const { logout } = useSession();
  // Joined already by the lobby? Then that answer, read once when the page opens.
  const location = useLocation();
  const [handed] = useState(() => joinedGameFrom(location.state, gameId));
  const [load, setLoad] = useState<Load>(() => (handed ? ready(handed) : { state: 'loading' }));

  const navigate = useNavigate();

  /**
   * No live game with this id (the join said so, or later the connection: 4404, e.g. after a
   * server restart, or a reload after the end): open it from Past games, which says "Game not
   * found. Try refreshing the page." if it isn't one of your saved games.
   */
  const showNotLive = useCallback(
    (endedWhileAway = false) => {
      navigate(pastGameLink(gameId), {
        replace: true,
        ...(endedWhileAway && { state: { endedWhileAway: true } satisfies PastGameState }),
      });
    },
    [gameId, navigate],
  );

  /** The connection ended for good because the game isn't live, or isn't yours. */
  const onGone = useCallback(
    (reason: 'not-found' | 'forbidden', whileAway: boolean) => {
      // Not live after the connection had dropped: it ended while you were away (#131).
      if (reason === 'not-found') showNotLive(whileAway);
      else {
        setLoad({
          state: 'error',
          message: "You're not a player in this game.",
          lobbyLink: true,
        });
      }
    },
    [showNotLive],
  );

  useEffect(() => {
    if (handed) return; // joined in the lobby
    let cancelled = false;
    gamesApi.join(gameId).then(
      (joined) => {
        if (!cancelled) setLoad(ready(joined));
      },
      (error: unknown) => {
        if (cancelled) return;
        if (isSessionRejected(error)) {
          logout(signOutReasonOf(error)); // back to the login screen, then here again
          return;
        }
        // Not live: finished (then it's in Past games), or no such game.
        if (error instanceof ApiError && error.code === 'GAME_NOT_FOUND') {
          showNotLive(false);
          return;
        }
        setLoad({ state: 'error', message: toUserMessage(error) });
      },
    );
    return () => {
      cancelled = true;
    };
  }, [gameId, handed, logout, showNotLive]);

  if (load.state === 'loading') return <Spinner label="Opening game…" />;

  if (load.state === 'error') {
    return (
      <section className="space-y-4">
        <h1 className="text-2xl font-semibold">
          Game <span className="font-mono">{gameId}</span>
        </h1>
        <Alert tone="error" small={false}>
          {load.message}
        </Alert>
        {load.lobbyLink && (
          <Link to="/lobby" className="inline-block text-amber-400 underline">
            Go to the lobby
          </Link>
        )}
      </section>
    );
  }

  return <LiveGame gameId={gameId} initial={load.snapshot} onAuthFailed={logout} onGone={onGone} />;
}
