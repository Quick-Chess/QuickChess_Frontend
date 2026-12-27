/**
 * Someone else's game, opened while you have one of your own (frontend #163; backend #175 and
 * #207: one game per player, so no watching either): the server answered 409 GAME_IN_PROGRESS,
 * or closed the connection with 4431 (you created or joined a game in another tab while
 * watching this one). Final: nothing retries. The popup leads to your game; the page keeps a
 * link to it once the popup is closed.
 */
import { useState } from 'react';
import { Link } from 'react-router';
import { useQuery } from '@tanstack/react-query';
import {
  GameInProgressDialog,
  gameKeys,
  gamesApi,
  type GameInProgress,
} from '../../../entities/game/index.ts';
import { Alert, buttonClassName } from '../../../shared/ui/index.ts';

export function PlayingElsewhere(props: {
  gameId: string;
  /** Your game, from the 409's details; undefined (the socket's 4431): read from GET /me/game. */
  yourGame?: GameInProgress;
}) {
  const { gameId, yourGame } = props;
  const { data: current } = useQuery({
    queryKey: gameKeys.current(),
    queryFn: () => gamesApi.currentGame(),
    enabled: yourGame === undefined,
    staleTime: 0,
    refetchOnMount: 'always',
  });
  const mine: GameInProgress | undefined =
    yourGame ??
    (current && current.status !== 'finished'
      ? { gameId: current.gameId, status: current.status }
      : undefined);
  const [dismissed, setDismissed] = useState(false);

  return (
    <section className="space-y-4">
      <h1 className="text-2xl font-semibold">
        Game <span className="font-mono">{gameId}</span>
      </h1>
      <Alert tone="warning" small={false} announce="urgent">
        You have a game of your own, so you can't watch this one. One game at a time.
      </Alert>
      <div className="flex flex-wrap gap-2">
        {mine && (
          <Link to={`/game/${mine.gameId}`} className={buttonClassName({ variant: 'primary' })}>
            Go to your game
          </Link>
        )}
        <Link to="/lobby" className={buttonClassName()}>
          Go to the lobby
        </Link>
      </div>
      <GameInProgressDialog
        game={dismissed ? undefined : mine}
        onClose={() => setDismissed(true)}
      />
    </section>
  );
}
