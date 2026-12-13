/**
 * The game page.
 *
 * 1. Join over HTTP (POST /games/:id/join). That seats a new opponent, and is harmless for
 *    someone already in the game (the creator, a refresh), so a shared link works the same for
 *    both players. Errors (no such game, game full) are shown here.
 * 2. Then the live part (<LiveGame>): a WebSocket connection to the game's room. Every change
 *    (opponent joined, moves, clocks, the end) arrives by itself; no reloading.
 */
import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router';
import { gameErrorMessage, getPastGame, joinGame } from '../api/games.ts';
import { ApiError, isSessionRejected } from '../api/http.ts';
import { LiveGame } from '../game/live/LiveGame.tsx';
import type { GameSnapshot } from '../game/useGameSocket.ts';
import { useSession } from '../session/session.ts';

type Load =
  | { state: 'loading' }
  | { state: 'error'; message: string }
  | { state: 'ready'; snapshot: GameSnapshot };

/**
 * A fresh page for each game id: going from a finished game to its rematch (/game/A →
 * /game/B) starts again from "Opening game…", with new state, connection and sounds.
 */
export default function GameRoute() {
  const { gameId = '' } = useParams();
  return <GamePage key={gameId} gameId={gameId} />;
}

function GamePage({ gameId }: { gameId: string }) {
  const { logout } = useSession();
  const [load, setLoad] = useState<Load>({ state: 'loading' });

  const navigate = useNavigate();

  useEffect(() => {
    let cancelled = false;
    joinGame(gameId).then(
      ({ yourColor, ...game }) => {
        if (!cancelled) {
          setLoad({
            state: 'ready',
            snapshot: { game, yourColor, receivedAt: performance.now() },
          });
        }
      },
      async (error: unknown) => {
        if (cancelled) return;
        if (isSessionRejected(error)) {
          logout(); // session rejected: back to the login screen, then here again
        } else if (error instanceof ApiError) {
          // Not live any more (the rematch time is over): if it's one of this account's saved
          // games, show its replay instead.
          if (error.code === 'GAME_NOT_FOUND') {
            const saved = await getPastGame(gameId).catch(() => undefined);
            if (cancelled) return;
            if (saved) {
              navigate(`/past-games/${gameId}`, { replace: true });
              return;
            }
          }
          setLoad({ state: 'error', message: gameErrorMessage(error.code, error.message) });
        } else {
          setLoad({ state: 'error', message: 'Something went wrong. Please try again.' });
        }
      },
    );
    return () => {
      cancelled = true;
    };
  }, [gameId, logout, navigate]);

  if (load.state === 'loading') return <p className="text-stone-400">Opening game…</p>;

  if (load.state === 'error') {
    return (
      <section className="space-y-4">
        <h1 className="text-2xl font-semibold">
          Game <span className="font-mono">{gameId}</span>
        </h1>
        <p className="rounded-md bg-red-950 px-3 py-2 text-red-300">{load.message}</p>
      </section>
    );
  }

  return <LiveGame gameId={gameId} initial={load.snapshot} onAuthFailed={logout} />;
}
