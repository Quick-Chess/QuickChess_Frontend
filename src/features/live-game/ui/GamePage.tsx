/**
 * The game page.
 *
 * 1. Read the game (GET /games/:id): the answer depends on your role in it
 *    (Quick-Chess/QuickChess_Backend#201). Opening a link seats nobody (#222):
 *    - a player → your game;
 *    - a waiting game you're not in → "Join this game?" (JoinOrWatch.tsx): Join as player, Watch
 *      (a public one) or back to the lobby;
 *    - a **public** game being played → "Watch this game?" (SeatOffer.tsx);
 *    - a private game being played by others → "This game is private" (403 GAME_PRIVATE);
 *    - you have a game of your own (409 GAME_IN_PROGRESS, backend #175, #207: one game per
 *      player, no watching either) → the popup that leads to it (PlayingElsewhere.tsx, #163);
 *    - 404 GAME_NOT_FOUND → its Past games page (below).
 *    A bot game just started hands its answer over (router state, entities/game joinedGame.ts).
 * 2. Then the live part (GameSession.tsx): one WebSocket connection to this game
 *    (/ws/games/<id>). The choice is sent on it ('join' or 'watch', #222): there is no HTTP join.
 *    A spectator who joins keeps the connection.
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
import { SeatOffer } from './SeatOffer.tsx';
import { PlayingElsewhere } from './PlayingElsewhere.tsx';
import type { GameSnapshot } from '../socket/useGameSocket.ts';
import { useSession, signOutReasonOf } from '../../auth/index.ts';
import {
  gameInProgress,
  gamesApi,
  joinedGameFrom,
  wantsToWatch,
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
  /** A waiting game you're not in: join or watch it (#222). */
  | { state: 'choose'; preview: GamePreview }
  /** A public game being played by others: watch it? (#222) */
  | { state: 'offer-watch'; white: string | undefined; black: string | undefined }
  /**
   * The live part. `initial` undefined: the socket sends the state. `intent`: not a player
   * yet, what was chosen (sent once the server offers it, #222).
   */
  | { state: 'ready'; initial?: GameSnapshot; intent?: 'join' | 'watch' };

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

function ready(game: GameAccess): Load {
  return { state: 'ready', initial: snapshotOf(game) };
}

/** What opening the game needs from the page. */
interface Flow {
  gameId: string;
  /** Opened from the Spectate list (#203): watch at once, no "Watch this game?" question. */
  watch: boolean;
  /** The page moved on (another game, or left): drop the answer. */
  isCancelled(): boolean;
  setLoad(load: Load): void;
  /** Signed out or not live: handled by the page (true), or not (false). */
  handled(error: unknown): boolean;
}

/** Read the game and show what your role allows. */
async function openGame(flow: Flow): Promise<void> {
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
    } else if (!flow.handled(error)) {
      flow.setLoad({ state: 'error', message: toUserMessage(error) });
    }
    return;
  }
  if (flow.isCancelled()) return;
  if (flow.watch && access.role === 'spectator') {
    flow.setLoad({ state: 'ready', intent: 'watch' });
    return;
  }
  if (flow.watch && access.role === 'visitor' && access.canWatch) {
    flow.setLoad({ state: 'ready', intent: 'watch' });
    return;
  }
  if (access.role === 'visitor') {
    flow.setLoad({ state: 'choose', preview: access });
  } else if (access.role === 'spectator') {
    flow.setLoad({ state: 'offer-watch', white: access.white?.name, black: access.black?.name });
  } else {
    flow.setLoad(ready(access));
  }
}

function GamePage({ gameId }: { gameId: string }) {
  const { logout } = useSession();
  // A bot game just started? Then that answer, read once when the page opens.
  const location = useLocation();
  const [handed] = useState(() => joinedGameFrom(location.state, gameId));
  // The Spectate list's button (#203): read once, like the handed game.
  const [watch] = useState(() => wantsToWatch(location.state, gameId));
  const [load, setLoad] = useState<Load>(() => (handed ? ready(handed) : { state: 'loading' }));

  const navigate = useNavigate();

  /**
   * No live game with this id (the read said so, or later the connection: 4404, e.g. after a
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
    (isCancelled: () => boolean): Flow => ({ gameId, watch, isCancelled, setLoad, handled }),
    [gameId, watch, handled],
  );

  useEffect(() => {
    if (handed) return; // a bot game just started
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
    return (
      <JoinOrWatch
        preview={load.preview}
        onJoin={() => setLoad({ state: 'ready', intent: 'join' })}
        onWatch={() => setLoad({ state: 'ready', intent: 'watch' })}
      />
    );
  }

  if (load.state === 'offer-watch') {
    return (
      <SeatOffer
        gameId={gameId}
        offer={{ kind: 'watch' }}
        onJoin={() => undefined}
        onWatch={() => setLoad({ state: 'ready', intent: 'watch' })}
      >
        {load.white && load.black && (
          <p className="text-sm text-ink-muted">
            {load.white} (White) against {load.black} (Black)
          </p>
        )}
      </SeatOffer>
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
      intent={load.intent}
      onAuthFailed={logout}
      onGone={showNotLive}
    />
  );
}
