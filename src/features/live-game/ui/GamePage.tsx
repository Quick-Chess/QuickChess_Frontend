/**
 * The game page.
 *
 * 1. Read the game (GET /games/:id): the answer depends on your role in it
 *    (Quick-Chess/QuickChess_Backend#201):
 *    - a player → your game;
 *    - a waiting **public** game you're not in → Join as player or Watch (JoinOrWatch.tsx);
 *    - a waiting **private** game you're not in → joined at once (POST /games/:id/join), as a
 *      shared link always did;
 *    - a **public** game being played → watching it (SpectatorGame.tsx);
 *    - a private game being played by others → "This game is private" (403 GAME_PRIVATE);
 *    - you have a game of your own (409 GAME_IN_PROGRESS, backend #175, #207: one game per
 *      player, no watching either) → the popup that leads to it (PlayingElsewhere.tsx, #163);
 *    - any 404 → joined anyway: an older server answers 404 for anyone else's game, and the
 *      join says whether there is a game (then GAME_NOT_FOUND opens Past games, below).
 *    Opened from the lobby's "Join a game", the lobby has joined already and hands its answer
 *    over (router state): the game is joined only once (entities/game joinedGame.ts, #49).
 * 2. Then the live part (GameSession.tsx): one WebSocket connection to this game
 *    (/ws/games/<id>), for a player or a spectator. A spectator who joins keeps it.
 *
 * The server holds only waiting and active games (Quick-Chess/QuickChess_Backend#177): a finished
 * game is read only from the database. So a game that isn't live (GAME_NOT_FOUND, or the
 * socket's 4404) opens its Past games page, which says "Game not found" if it isn't one of yours.
 */
import { useCallback, useEffect, useState } from 'react';
import { useLocation, useNavigate, useParams } from 'react-router';
import { GameSession } from './GameSession.tsx';
import { GameRefusal } from './GameRefusal.tsx';
import { JoinOrWatch } from './JoinOrWatch.tsx';
import { PlayingElsewhere } from './PlayingElsewhere.tsx';
import type { GameSnapshot } from '../socket/useGameSocket.ts';
import { useSession, signOutReasonOf } from '../../auth/index.ts';
import {
  gameInProgress,
  gamesApi,
  joinedGameFrom,
  pastGameLink,
  type GameAccess,
  type GameInProgress,
  type GamePreview,
  type PastGameState,
} from '../../../entities/game/index.ts';
import { ApiError, isSessionRejected } from '../../../shared/api/index.ts';
import { toUserMessage } from '../../../shared/lib/errors.ts';
import { Alert, Spinner } from '../../../shared/ui/index.ts';

type Load =
  | { state: 'loading' }
  | { state: 'error'; message: string }
  | { state: 'private' }
  /** You have a game of your own (409 GAME_IN_PROGRESS, backend #175, #207): the popup. */
  | { state: 'in-progress'; yourGame: GameInProgress }
  | { state: 'choose'; preview: GamePreview; joining: boolean; message?: string }
  /** `initial` undefined: watching a waiting game from its preview (the socket sends the state). */
  | { state: 'ready'; initial?: GameSnapshot; notice?: string };

/** "Someone else took the seat first" (a lost race to join from the preview). */
const SEAT_TAKEN = 'Someone just took the seat. You can still watch.';

/**
 * A fresh page for each game id: going from one game to another (/game/A → /game/B) starts again
 * from "Opening game…", with new state, connection and sounds.
 */
export default function GameRoute() {
  const { gameId = '' } = useParams();
  return <GamePage key={gameId} gameId={gameId} />;
}

const snapshotOf = (game: GameAccess): GameSnapshot | undefined => {
  if (game.role === 'visitor') return undefined;
  const { yourColor, role: _role, ...view } = game;
  return { game: view, yourColor, receivedAt: performance.now() };
};

function ready(game: GameAccess, notice?: string): Load {
  return { state: 'ready', initial: snapshotOf(game), ...(notice && { notice }) };
}

/** What opening and joining need from the page. */
interface Flow {
  gameId: string;
  /** The page moved on (another game, or left): drop the answer. */
  isCancelled(): boolean;
  setLoad(load: Load): void;
  /** Signed out or not live: handled by the page (true), or not (false). */
  handled(error: unknown): boolean;
}

/** Read the game and show what your role allows. */
async function openGame(flow: Flow, notice?: string): Promise<void> {
  let access: GameAccess;
  try {
    access = await gamesApi.get(flow.gameId);
  } catch (error) {
    if (flow.isCancelled()) return;
    const yourGame = gameInProgress(error);
    if (isSessionRejected(error)) {
      flow.handled(error);
    } else if (yourGame) {
      flow.setLoad({ state: 'in-progress', yourGame });
    } else if (error instanceof ApiError && error.code === 'GAME_PRIVATE') {
      flow.setLoad({ state: 'private' });
    } else if (error instanceof ApiError && error.status === 404) {
      // An older server says 404 for anyone else's game; or the game just went. The join tells.
      await joinGame(flow);
    } else {
      flow.setLoad({ state: 'error', message: toUserMessage(error) });
    }
    return;
  }
  if (flow.isCancelled()) return;
  if (access.role !== 'visitor') {
    flow.setLoad(ready(access, notice));
  } else if (access.canWatch) {
    flow.setLoad({ state: 'choose', preview: access, joining: false, message: notice });
  } else {
    await joinGame(flow); // a private waiting game: the link was shared to invite you
  }
}

/** Take the empty seat. From the preview, a lost race reads the game again (to watch it). */
async function joinGame(flow: Flow, fromPreview?: GamePreview): Promise<void> {
  try {
    const joined = await gamesApi.join(flow.gameId);
    if (!flow.isCancelled()) flow.setLoad(ready(joined));
  } catch (error) {
    if (flow.isCancelled() || flow.handled(error)) return;
    const yourGame = gameInProgress(error);
    if (yourGame) {
      flow.setLoad({ state: 'in-progress', yourGame });
    } else if (fromPreview && error instanceof ApiError && error.code === 'GAME_FULL') {
      await openGame(flow, SEAT_TAKEN);
    } else if (fromPreview) {
      flow.setLoad({
        state: 'choose',
        preview: fromPreview,
        joining: false,
        message: toUserMessage(error),
      });
    } else {
      flow.setLoad({ state: 'error', message: toUserMessage(error) });
    }
  }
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
   * server restart or a reload after the end): open it from Past games, which says "Game not
   * found. Try refreshing the page." if it isn't one of your saved games. `endedWhileAway`: the
   * connection had dropped first, so it most likely ended while you were away (#131).
   */
  const showNotLive = useCallback(
    (endedWhileAway: boolean) => {
      navigate(pastGameLink(gameId), {
        replace: true,
        ...(endedWhileAway && { state: { endedWhileAway: true } satisfies PastGameState }),
      });
    },
    [gameId, navigate],
  );

  /** What a failed request means here; true if it was handled (signed out, not live). */
  const handled = useCallback(
    (error: unknown): boolean => {
      if (isSessionRejected(error)) {
        logout(signOutReasonOf(error)); // back to the login screen, then here again
        return true;
      }
      if (error instanceof ApiError && error.code === 'GAME_NOT_FOUND') {
        showNotLive(false); // finished (then it's in Past games), or no such game
        return true;
      }
      return false;
    },
    [logout, showNotLive],
  );

  const flow = useCallback(
    (isCancelled: () => boolean): Flow => ({ gameId, isCancelled, setLoad, handled }),
    [gameId, handled],
  );

  useEffect(() => {
    if (handed) return; // joined in the lobby
    let cancelled = false;
    void openGame(flow(() => cancelled));
    return () => {
      cancelled = true;
    };
  }, [handed, flow]);

  if (load.state === 'loading') return <Spinner label="Opening game…" />;

  if (load.state === 'private') return <GameRefusal gameId={gameId} kind="private" />;

  if (load.state === 'in-progress') {
    return <PlayingElsewhere gameId={gameId} yourGame={load.yourGame} />;
  }

  if (load.state === 'choose') {
    const { preview } = load;
    return (
      <JoinOrWatch
        preview={preview}
        joining={load.joining}
        message={load.message}
        onJoin={() => {
          setLoad({ ...load, joining: true, message: undefined });
          void joinGame(
            flow(() => false),
            preview,
          );
        }}
        onWatch={() => setLoad({ state: 'ready' })}
      />
    );
  }

  if (load.state === 'error') {
    return (
      <section className="space-y-4">
        <h1 className="text-2xl font-semibold">
          Game <span className="font-mono">{gameId}</span>
        </h1>
        <Alert tone="error" small={false}>
          {load.message}
        </Alert>
      </section>
    );
  }

  return (
    <GameSession
      gameId={gameId}
      initial={load.initial}
      notice={load.notice}
      onAuthFailed={logout}
      onGone={showNotLive}
    />
  );
}
