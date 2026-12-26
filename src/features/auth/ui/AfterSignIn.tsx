/**
 * Where a signed-in player lands from the login screen (frontend #163): a shared game link they
 * came in with (useReturnTo); otherwise their own game if they have one, waiting or being played
 * (GET /me/game; backend #175: one at most), so a player who signs in on a second device goes
 * straight back to it before the away rules run out; otherwise the lobby. The game is asked for
 * afresh (another account may have used this device), and the lobby is the answer if that fails.
 */
import { useQuery } from '@tanstack/react-query';
import { Navigate } from 'react-router';
import { gameKeys, gamesApi } from '../../../entities/game/index.ts';
import { Spinner } from '../../../shared/ui/index.ts';

const LOBBY = '/lobby';

export function AfterSignIn({ returnTo }: { returnTo: string }) {
  const invited = returnTo !== LOBBY;
  const { data: game, isFetching } = useQuery({
    queryKey: gameKeys.current(),
    queryFn: () => gamesApi.currentGame(),
    enabled: !invited,
    staleTime: 0,
    refetchOnMount: 'always',
    retry: false,
  });

  if (invited) return <Navigate to={returnTo} replace />;
  if (isFetching) return <Spinner label="Opening…" />;
  const yours = game && game.status !== 'finished' ? `/game/${game.gameId}` : LOBBY;
  return <Navigate to={yours} replace />;
}
