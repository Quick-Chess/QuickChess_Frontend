/**
 * A player's profile (/players/:username; #182, Quick-Chess/QuickChess_Backend#202), for anyone
 * signed in: the username, when they joined, their record against people and against the
 * computer (kept apart, as on Past games: #58), and their public games, newest first, 20 at a
 * time with Load more. A row opens the game's public replay. Private games count in the record,
 * as numbers only, and are never listed. Your own profile says so.
 *
 * A 404 (no such account, or banned) → "No player with this name".
 */
import { useInfiniteQuery, useQuery } from '@tanstack/react-query';
import { Link, useParams } from 'react-router';
import {
  AssistedBadge,
  BotAvatar,
  botLabel,
  playerKeys,
  playersApi,
  resultReason,
  timeControlText,
  type PlayerStats,
  type PublicGameSummary,
} from '../../../entities/game/index.ts';
import { ApiError } from '../../../shared/api/index.ts';
import { countOf, noun } from '../../../shared/lib/plural.ts';
import { useDocumentTitle } from '../../../shared/lib/useDocumentTitle.ts';
import { Alert, Badge, Button, listClassName, PageHeader } from '../../../shared/ui/index.ts';
import { displayName, useSession } from '../../auth/index.ts';

export default function PlayerProfileRoute() {
  const { username = '' } = useParams();
  return <PlayerProfilePage key={username.toLowerCase()} username={username} />;
}

function PlayerProfilePage({ username }: { username: string }) {
  const { session } = useSession();
  const profile = useQuery({
    queryKey: playerKeys.profile(username),
    queryFn: () => playersApi.profile(username),
  });
  useDocumentTitle(`${profile.data?.username ?? username} · QuickChess`);

  if (profile.isPending) return <p className="text-ink-subtle">Opening profile…</p>;
  if (profile.isError) {
    return (
      <section className="space-y-4">
        <h1 className="text-2xl font-semibold">Player</h1>
        <Alert tone="error" small={false}>
          {isNotFound(profile.error)
            ? 'No player with this name.'
            : 'Could not load this profile. Please try again.'}
        </Alert>
        {!isNotFound(profile.error) && (
          <Button onClick={() => void profile.refetch()}>Try again</Button>
        )}
      </section>
    );
  }

  const { data } = profile;
  const yours = displayName(session)?.toLowerCase() === data.username.toLowerCase();
  return (
    <section className="space-y-8">
      <PageHeader
        title={data.username}
        description={
          <>
            Joined{' '}
            {new Date(data.joinedAt).toLocaleDateString(undefined, {
              month: 'long',
              year: 'numeric',
            })}
          </>
        }
      />

      <div className="space-y-3">
        <h2 className="text-lg font-semibold">Record</h2>
        <dl className="grid gap-3 sm:grid-cols-2">
          <Record label="Against people" stats={data.stats.human} />
          <Record label="Against the computer" stats={data.stats.bot} />
        </dl>
        <p className="text-xs text-ink-muted">
          Finished games, private ones included. Aborted games and games with takebacks or hints
          don’t count.
        </p>
      </div>

      <div className="space-y-3">
        <h2 className="text-lg font-semibold">Public games</h2>
        {yours && (
          <p className="text-sm text-ink-muted">
            This is your profile. Only your public games are listed here; all your games are in Past
            games.
          </p>
        )}
        <PublicGames username={data.username} />
      </div>
    </section>
  );
}

function isNotFound(error: unknown): boolean {
  return error instanceof ApiError && error.status === 404;
}

/** One record, with text labels (never colour alone). Win rate over the games counted. */
function Record({ label, stats }: { label: string; stats: PlayerStats }) {
  const rate = stats.played > 0 ? `${Math.round((stats.wins / stats.played) * 100)}%` : '—';
  return (
    <div className="space-y-1 rounded-card border border-line px-4 py-3">
      <dt className="text-sm text-ink-muted">{label}</dt>
      <dd className="flex flex-wrap gap-x-4 gap-y-1 tabular-nums">
        <span>
          <span className="font-semibold">{stats.played}</span> {noun(stats.played, 'game')}
        </span>
        <span>
          <span className="font-semibold">{stats.wins}</span> {noun(stats.wins, 'win')}
        </span>
        <span>
          <span className="font-semibold">{stats.losses}</span>{' '}
          {noun(stats.losses, 'loss', 'losses')}
        </span>
        <span>
          <span className="font-semibold">{stats.draws}</span> {noun(stats.draws, 'draw')}
        </span>
        <span>
          <span className="font-semibold">{rate}</span> won
        </span>
      </dd>
    </div>
  );
}

function PublicGames({ username }: { username: string }) {
  const games = useInfiniteQuery({
    queryKey: playerKeys.publicGames(username),
    queryFn: ({ pageParam }) => playersApi.publicGames(username, pageParam),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (last) => last.nextCursor ?? undefined,
  });

  if (games.isPending) return <Skeleton />;
  if (games.isError && !games.data) {
    return (
      <div className="space-y-2">
        <Alert tone="error">Could not load the games. Please try again.</Alert>
        <Button onClick={() => void games.refetch()}>Try again</Button>
      </div>
    );
  }

  const rows = games.data.pages.flatMap((page) => page.games);
  if (rows.length === 0) return <p className="text-ink-muted">No public games yet.</p>;

  return (
    <div className="space-y-3">
      <ul className={listClassName()}>
        {rows.map((game) => (
          <li key={game.gameId}>
            <GameRow game={game} />
          </li>
        ))}
      </ul>
      {games.isFetchingNextPage && <Skeleton rows={2} />}
      {games.isFetchNextPageError && (
        <Alert tone="error">Could not load more games. Please try again.</Alert>
      )}
      {games.hasNextPage && !games.isFetchingNextPage && (
        <Button onClick={() => void games.fetchNextPage()}>Load more</Button>
      )}
    </div>
  );
}

const OUTCOME_LABEL = { win: 'Won', loss: 'Lost', draw: 'Draw', aborted: 'Aborted' } as const;
const OUTCOME_TONE = {
  win: 'success',
  loss: 'danger',
  draw: 'neutral',
  aborted: 'neutral',
} as const;

/** One game from the profile's player's side; the whole row opens the replay. */
function GameRow({ game }: { game: PublicGameSummary }) {
  return (
    <Link
      to={`/games/${encodeURIComponent(game.gameId)}/replay`}
      className="flex flex-wrap items-center gap-x-4 gap-y-1 px-4 py-3 hover:bg-stone-800"
    >
      <Badge tone={OUTCOME_TONE[game.outcome]} className="min-w-12 text-center uppercase">
        {OUTCOME_LABEL[game.outcome]}
      </Badge>
      <span className="text-xl leading-none" aria-label={`Played ${game.color}`}>
        {game.color === 'white' ? '♔' : '♚'}
      </span>
      <span className="min-w-40">
        {game.bot ? (
          <span className="inline-flex items-center gap-2">
            <BotAvatar avatarKey={game.bot.characterId} size={24} label="Computer" />
            <span>
              vs <span className="font-medium">{botLabel(game.bot)}</span>
            </span>
          </span>
        ) : (
          <span>
            vs <span className="font-medium">{game.opponent.name}</span>
          </span>
        )}
      </span>
      {game.assisted && <AssistedBadge />}
      <span className="text-sm text-stone-300">{resultReason(game.result, null)}</span>
      <span className="ml-auto text-right text-xs text-stone-400">
        {timeControlText(game.timeControl)} · {countOf(game.movesPlayed, 'move')} ·{' '}
        {new Date(game.endedAt).toLocaleDateString(undefined, {
          day: 'numeric',
          month: 'short',
          year: 'numeric',
        })}
      </span>
    </Link>
  );
}

/** Grey rows while games load: the list keeps its shape. */
function Skeleton({ rows = 3 }: { rows?: number }) {
  return (
    <div role="status" aria-label="Loading games">
      <ul className={listClassName()} aria-hidden="true">
        {Array.from({ length: rows }, (_, i) => (
          <li key={i} className="px-4 py-3">
            <span className="block h-5 w-2/3 animate-pulse rounded bg-stone-800 motion-reduce:animate-none" />
          </li>
        ))}
      </ul>
    </div>
  );
}
