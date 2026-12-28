/**
 * "Your current game" at the top of the lobby: your game waiting for an opponent or in progress,
 * to get back to it (after closing the tab, or logging in on another device: login lands in the
 * lobby, not in the game, #163). Highlighted while live, with Continue (in progress) or Open
 * (waiting). One at most (backend #175, one game per player).
 * Finished games are on the Past games page. A game against the computer shows its icon, name
 * and strength (#61).
 */
import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router';
import { BotAvatar, botLabel, gameKeys, gamesApi } from '../../../entities/game/index.ts';
import { listClassName } from '../../../shared/ui/index.ts';

export function CurrentGame() {
  // Asked again each time the lobby opens: a game may have started or ended meanwhile. If it
  // fails, there is no list; the lobby works without it.
  const { data: game } = useQuery({
    queryKey: gameKeys.current(),
    queryFn: () => gamesApi.currentGame(),
    staleTime: 0,
    refetchOnMount: 'always',
  });

  if (!game) return null;

  return (
    <section aria-labelledby="current-game" className="space-y-3">
      <h2 id="current-game" className="text-lg font-semibold">
        Your current game
      </h2>
      <ul className={listClassName('ring-2 ring-amber-400/60')}>
        {[game].map((game) => (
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
                <span className="text-amber-300">
                  {/* A Play search (backend #242) is looking; a private game waits for its friend. */}
                  {game.matchmaking ? 'Searching for an opponent' : 'Waiting for an opponent'}
                </span>
              ) : (
                <span className="text-green-400">In progress · {game.movesPlayed} moves</span>
              )}
              <span className="ml-auto font-mono text-xs text-stone-400">{game.gameId}</span>
              <span className="font-medium text-amber-300">
                {game.status === 'active' ? 'Continue →' : 'Open →'}
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
