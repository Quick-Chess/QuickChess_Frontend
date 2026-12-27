/**
 * Past games (/past-games): your win/loss record, then your finished games, 20 per page,
 * newest first.
 *
 * Filters: All / Won / Lost / Drawn, and All / People / Computer (#61). The filters and the page
 * are in the address (/past-games?result=win&opponent=bot&page=2), so Back, reload and shared
 * links keep them.
 * Clicking a game opens its replay (/past-games/:id).
 *
 * The list is the query `gameKeys.pastList({ result, page, opponent })`. Going to another page or filter keeps
 * the list shown (dimmed, marked busy) until the next one arrives, instead of a spinner each time.
 * A 401 logs out (the query client reports it, shared/api/queryClient.ts).
 */
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { Link, useSearchParams } from 'react-router';
import { YourRecord } from './YourRecord.tsx';
import { AssistedBadge, OpponentName } from './SavedGameParts.tsx';
import {
  gameKeys,
  gamesApi,
  type OpponentFilter,
  type PastGamesPage,
  type ResultFilter,
  VisibilityBadge,
  resultReason,
} from '../../../entities/game/index.ts';
import { cx } from '../../../shared/ui/index.ts';
import {
  Alert,
  Badge,
  Button,
  listClassName,
  PageHeader,
  Spinner,
} from '../../../shared/ui/index.ts';

const FILTERS: { value: ResultFilter; label: string }[] = [
  { value: 'all', label: 'All' },
  { value: 'win', label: 'Won' },
  { value: 'loss', label: 'Lost' },
  { value: 'draw', label: 'Drawn' },
];

const isFilter = (value: string | null): value is ResultFilter =>
  FILTERS.some((f) => f.value === value);

const OPPONENTS: { value: OpponentFilter; label: string }[] = [
  { value: 'all', label: 'All' },
  { value: 'human', label: 'People' },
  { value: 'bot', label: 'Computer' },
];

const isOpponent = (value: string | null): value is OpponentFilter =>
  OPPONENTS.some((o) => o.value === value);

export default function PastGamesPage() {
  const [params, setParams] = useSearchParams();

  const resultParam = params.get('result');
  const result: ResultFilter = isFilter(resultParam) ? resultParam : 'all';
  const opponentParam = params.get('opponent');
  const opponent: OpponentFilter = isOpponent(opponentParam) ? opponentParam : 'all';
  const pageParam = Number(params.get('page'));
  const page = Number.isInteger(pageParam) && pageParam >= 1 ? pageParam : 1;

  const list = useQuery({
    queryKey: gameKeys.pastList({ result, page, opponent }),
    queryFn: () => gamesApi.pastGames({ result, page, opponent }),
    placeholderData: keepPreviousData,
    // Asked again each time the page opens: a game may have just ended.
    staleTime: 0,
  });

  /** Change a filter and/or the page in the address (a new filter starts at page 1). */
  function show(next: { result?: ResultFilter; opponent?: OpponentFilter; page?: number }) {
    const nextResult = next.result ?? result;
    const nextOpponent = next.opponent ?? opponent;
    const nextPage = next.page ?? 1;
    const query: Record<string, string> = {};
    if (nextResult !== 'all') query.result = nextResult;
    if (nextOpponent !== 'all') query.opponent = nextOpponent;
    if (nextPage !== 1) query.page = String(nextPage);
    setParams(query);
    window.scrollTo({ top: 0 });
  }

  return (
    <section className="space-y-6">
      <PageHeader title="Past games" />

      <YourRecord />

      <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
        <div role="group" aria-label="Filter by result" className="flex flex-wrap gap-2">
          {FILTERS.map((filter) => (
            <Button
              key={filter.value}
              variant="option"
              aria-pressed={result === filter.value}
              onClick={() => show({ result: filter.value })}
              className="py-1.5"
            >
              {filter.label}
            </Button>
          ))}
        </div>
        <div role="group" aria-label="Filter by opponent" className="flex flex-wrap gap-2">
          {OPPONENTS.map((option) => (
            <Button
              key={option.value}
              variant="option"
              aria-pressed={opponent === option.value}
              onClick={() => show({ opponent: option.value })}
              className="py-1.5"
            >
              {option.label}
            </Button>
          ))}
        </div>
      </div>

      {list.isPending && <Spinner label="Loading…" />}
      {list.isError && !list.data && (
        <Alert tone="error" small={false}>
          Could not load your past games. Try again.
        </Alert>
      )}
      {list.data && (
        // The previous page while the next one loads: dimmed and marked busy.
        <div
          aria-busy={list.isPlaceholderData}
          className={cx(list.isPlaceholderData && 'opacity-60 transition-opacity')}
        >
          <GameList
            data={list.data}
            filtered={result !== 'all' || opponent !== 'all'}
            onPage={(p) => show({ page: p })}
          />
        </div>
      )}
    </section>
  );
}

function GameList(props: { data: PastGamesPage; filtered: boolean; onPage(page: number): void }) {
  const { data, filtered, onPage } = props;

  if (data.total === 0) {
    return (
      <p className="text-stone-400">
        {filtered ? 'No games match these filters yet.' : 'No finished games yet.'}
      </p>
    );
  }
  if (data.games.length === 0) {
    return (
      <p className="text-stone-400">
        There is no page {data.page}.{' '}
        <Button variant="link" onClick={() => onPage(1)}>
          Go to page 1
        </Button>
      </p>
    );
  }

  const first = (data.page - 1) * data.pageSize + 1;
  const last = first + data.games.length - 1;

  return (
    <div className="space-y-4">
      <ul className={listClassName()}>
        {data.games.map((game) => (
          <li key={game.gameId}>
            <Link
              to={`/past-games/${game.gameId}`}
              className="flex flex-wrap items-center gap-x-4 gap-y-1 px-4 py-3 hover:bg-stone-800"
            >
              <Badge tone={OUTCOME_TONE[game.outcome]} className="min-w-12 text-center uppercase">
                {OUTCOME_LABEL[game.outcome]}
              </Badge>
              <span className="text-xl leading-none">{game.yourColor === 'white' ? '♔' : '♚'}</span>
              <span className="min-w-40">
                <OpponentName name={game.opponent.name} bot={game.bot} />
              </span>
              {game.assisted && <AssistedBadge />}
              {game.visibility && <VisibilityBadge visibility={game.visibility} />}
              <span className="text-sm text-stone-300">
                {resultReason(game.result, game.yourColor)}
              </span>
              <span className="ml-auto text-right text-xs text-stone-400">
                {game.movesPlayed} moves · {formatDate(game.endedAt)}
              </span>
            </Link>
          </li>
        ))}
      </ul>

      <p className="text-sm text-stone-400">
        Showing {first}–{last} of {data.total}
      </p>
      <Pagination page={data.page} totalPages={data.totalPages} onPage={onPage} />
    </div>
  );
}

// 'aborted': a bot game with no result (#61); it doesn't count.
const OUTCOME_LABEL = { win: 'Won', loss: 'Lost', draw: 'Draw', aborted: 'Aborted' } as const;
const OUTCOME_TONE = {
  win: 'success',
  loss: 'danger',
  draw: 'neutral',
  aborted: 'neutral',
} as const;

function formatDate(iso: string): string {
  return new Date(iso).toLocaleString(undefined, {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

/**
 * Previous · 1 … 4 5 6 … 12 · Next. Shows the first and last page, and the pages next to the
 * current one; gaps are "…". Hidden when everything fits on one page.
 */
function Pagination(props: { page: number; totalPages: number; onPage(page: number): void }) {
  const { page, totalPages, onPage } = props;
  if (totalPages <= 1) return null;

  const shown = [...new Set([1, page - 1, page, page + 1, totalPages])]
    .filter((p) => p >= 1 && p <= totalPages)
    .sort((a, b) => a - b);

  return (
    <nav aria-label="Pages" className="flex flex-wrap items-center gap-2">
      <Button size="sm" disabled={page <= 1} onClick={() => onPage(page - 1)}>
        ← Previous
      </Button>
      {shown.map((p, i) => (
        <span key={p} className="flex items-center gap-2">
          {i > 0 && p - shown[i - 1]! > 1 && <span className="text-stone-400">…</span>}
          <Button
            variant="option"
            size="sm"
            aria-current={p === page ? 'page' : undefined}
            onClick={() => onPage(p)}
          >
            {p}
          </Button>
        </span>
      ))}
      <Button size="sm" disabled={page >= totalPages} onClick={() => onPage(page + 1)}>
        Next →
      </Button>
    </nav>
  );
}
