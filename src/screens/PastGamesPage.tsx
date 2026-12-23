/**
 * Past games (/past-games): your win/loss record, then your finished games, 20 per page,
 * newest first.
 *
 * Filter: All / Won / Lost / Drawn. The filter and the page are in the address
 * (/past-games?result=win&page=2), so Back, reload and shared links keep them.
 * Clicking a game opens its replay (/past-games/:id).
 */
import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router';
import { resultReason } from '../game/gameText.ts';
import { useSession } from '../features/auth/index.ts';
import { YourRecord } from './YourRecord.tsx';
import { gamesApi, type PastGamesPage, type ResultFilter } from '../entities/game/index.ts';
import { isSessionRejected } from '../shared/api/index.ts';
import { Alert, Badge, Button, listClassName, PageHeader, Spinner } from '../shared/ui/index.ts';

const FILTERS: { value: ResultFilter; label: string }[] = [
  { value: 'all', label: 'All' },
  { value: 'win', label: 'Won' },
  { value: 'loss', label: 'Lost' },
  { value: 'draw', label: 'Drawn' },
];

const isFilter = (value: string | null): value is ResultFilter =>
  FILTERS.some((f) => f.value === value);

type Load =
  | { state: 'loading' }
  | { state: 'error'; message: string }
  | { state: 'ready'; data: PastGamesPage };

/** A finished request, with the filter and page it was for. */
type Loaded = { query: string; load: Load };

export default function PastGamesPage() {
  const { logout } = useSession();
  const [params, setParams] = useSearchParams();

  const resultParam = params.get('result');
  const result: ResultFilter = isFilter(resultParam) ? resultParam : 'all';
  const pageParam = Number(params.get('page'));
  const page = Number.isInteger(pageParam) && pageParam >= 1 ? pageParam : 1;

  const query = `${result}:${page}`;
  const [loaded, setLoaded] = useState<Loaded>();
  // Until the answer for THIS filter and page arrives, it's loading (not the previous list).
  const load: Load = loaded?.query === query ? loaded.load : { state: 'loading' };

  useEffect(() => {
    let cancelled = false;
    gamesApi.pastGames({ result, page }).then(
      (data) => {
        if (!cancelled) setLoaded({ query, load: { state: 'ready', data } });
      },
      (error: unknown) => {
        if (cancelled) return;
        if (isSessionRejected(error)) logout();
        else
          setLoaded({
            query,
            load: {
              state: 'error',
              message: 'Could not load your past games. Try again.',
            },
          });
      },
    );
    return () => {
      cancelled = true;
    };
  }, [result, page, query, logout]);

  /** Change the filter and/or page in the address (a new filter starts at page 1). */
  function show(next: { result?: ResultFilter; page?: number }) {
    const nextResult = next.result ?? result;
    const nextPage = next.page ?? 1;
    const query: Record<string, string> = {};
    if (nextResult !== 'all') query.result = nextResult;
    if (nextPage !== 1) query.page = String(nextPage);
    setParams(query);
    window.scrollTo({ top: 0 });
  }

  return (
    <section className="space-y-6">
      <PageHeader title="Past games" />

      <YourRecord />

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

      {load.state === 'loading' && <Spinner label="Loading…" />}
      {load.state === 'error' && (
        <Alert tone="error" small={false}>
          {load.message}
        </Alert>
      )}
      {load.state === 'ready' && (
        <GameList data={load.data} filtered={result !== 'all'} onPage={(p) => show({ page: p })} />
      )}
    </section>
  );
}

function GameList(props: { data: PastGamesPage; filtered: boolean; onPage(page: number): void }) {
  const { data, filtered, onPage } = props;

  if (data.total === 0) {
    return (
      <p className="text-stone-400">
        {filtered ? 'No games with this result yet.' : 'No finished games yet.'}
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
              <Badge tone={OUTCOME_TONE[game.outcome]} className="w-12 text-center uppercase">
                {OUTCOME_LABEL[game.outcome]}
              </Badge>
              <span className="text-xl leading-none">{game.yourColor === 'white' ? '♔' : '♚'}</span>
              <span className="min-w-40">
                vs <span className="font-medium">{game.opponent.name}</span>
              </span>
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

const OUTCOME_LABEL = { win: 'Won', loss: 'Lost', draw: 'Draw' } as const;
const OUTCOME_TONE = { win: 'success', loss: 'danger', draw: 'neutral' } as const;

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
