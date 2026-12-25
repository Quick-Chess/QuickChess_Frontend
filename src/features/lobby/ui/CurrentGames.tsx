/**
 * "Your current games" in the lobby: games waiting for an opponent or in progress, to get back
 * to them (e.g. after closing the tab). Finished games are on the Past games page. A game
 * against the computer shows its icon, name and strength (#61).
 */
import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router';
import { BotAvatar, botLabel, gameKeys, gamesApi } from '../../../entities/game/index.ts';
import { listClassName } from '../../../shared/ui/index.ts';

export function CurrentGames() {
  // Asked again each time the lobby opens: a game may have started or ended meanwhile. If it
  // fails, there is no list; the lobby works without it.
  const { data: games } = useQuery({
    queryKey: gameKeys.current(),
    queryFn: () => gamesApi.currentGames(),
    staleTime: 0,
    refetchOnMount: 'always',
  });

  if (!games || games.length === 0) return null;

  return (
    <div className="space-y-3">
      <h2 className="text-lg font-semibold">Your current games</h2>
      <ul className={listClassName()}>
        {games.map((game) => (
          <li key={game.gameId}>
            <Link
              to={`/game/${game.gameId}`}
              className="flex flex-wrap items-center gap-x-4 gap-y-1 px-4 py-3 hover:bg-stone-800"
            >
              <span className="text-xl leading-none">{game.yourColor === 'white' ? '♔' : '♚'}</span>
              <span className="min-w-40">
                {game.bot ? (
                  <span className="inline-flex items-center gap-2">
                    <BotAvatar avatarKey={game.bot.characterId} size={24} label="Computer" />
                    <span>
                      vs <span className="font-medium">{botLabel(game.bot)}</span>
                    </span>
                  </span>
                ) : (
                  <>
                    vs{' '}
                    {game.opponent ? (
                      <span className="font-medium">{game.opponent.name}</span>
                    ) : (
                      <span className="italic text-stone-400">nobody yet</span>
                    )}
                  </>
                )}
              </span>
              {game.status === 'waiting' ? (
                <span className="text-amber-300">Waiting for an opponent</span>
              ) : (
                <span className="text-green-400">In progress · {game.movesPlayed} moves</span>
              )}
              {game.bot && game.status === 'active' && (
                <span aria-hidden="true" className="font-medium text-amber-300">
                  Continue →
                </span>
              )}
              <span className="ml-auto font-mono text-xs text-stone-400">{game.gameId}</span>
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}
