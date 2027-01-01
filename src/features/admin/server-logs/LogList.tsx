/**
 * The log entries (#153): newest first, 50 at a time; "Load older" asks for the entries before
 * the last one shown (GET /admin/logs?before=<id>). Each entry opens to show everything saved
 * about it, and offers to show the entries of the same request, player or game (a search).
 */
import { useInfiniteQuery } from '@tanstack/react-query';
import { useId } from 'react';
import {
  adminApi,
  adminKeys,
  useAdminAccessCheck,
  type LogEntry,
  type LogFilters,
} from '../../../entities/admin/index.ts';
import { toUserMessage } from '../../../shared/lib/errors.ts';
import { Alert, Button, listClassName, Spinner } from '../../../shared/ui/index.ts';
import { LevelLabel } from '../ui/LevelLabel.tsx';
import { MAX_SEARCH } from './logFilters.ts';

const timeFormat = new Intl.DateTimeFormat(undefined, {
  month: 'short',
  day: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
  second: '2-digit',
});

export function LogList({
  filters,
  onChange,
}: {
  filters: LogFilters;
  onChange: (patch: Partial<LogFilters>) => void;
}) {
  const list = useInfiniteQuery({
    queryKey: adminKeys.logs(filters),
    queryFn: ({ pageParam }) => adminApi.logs(filters, pageParam),
    initialPageParam: undefined as number | undefined,
    getNextPageParam: (page) => (page.hasMore ? page.entries.at(-1)?.id : undefined),
  });
  useAdminAccessCheck(list.error);
  const headingId = useId();
  const entries = list.data?.pages.flatMap((page) => page.entries) ?? [];

  return (
    <section className="space-y-3" aria-labelledby={headingId}>
      <h2 id={headingId} className="text-lg font-semibold">
        Log entries
      </h2>
      {list.isPending ? (
        <Spinner label="Loading the entries…" />
      ) : list.isError && entries.length === 0 ? (
        <Alert tone="error">Couldn't load the entries: {toUserMessage(list.error)}</Alert>
      ) : entries.length === 0 ? (
        <p className="text-ink-muted">No entries match these filters.</p>
      ) : (
        <>
          <ul className={listClassName()}>
            {entries.map((entry) => (
              <li key={entry.id}>
                <Entry entry={entry} onSearch={(search) => onChange({ search })} />
              </li>
            ))}
          </ul>
          {list.isFetchNextPageError && (
            <Alert tone="error">Couldn't load older entries: {toUserMessage(list.error)}</Alert>
          )}
          {list.hasNextPage && (
            <Button
              size="sm"
              onClick={() => void list.fetchNextPage()}
              busy={list.isFetchingNextPage}
            >
              {list.isFetchingNextPage ? 'Loading…' : 'Load older'}
            </Button>
          )}
        </>
      )}
    </section>
  );
}

/** What an entry can be searched by: the same request, player or game. */
const LINKS = [
  { key: 'requestId', label: 'Show this request' },
  { key: 'username', label: 'Show this player' },
  { key: 'gameId', label: 'Show this game' },
] as const;

function Entry({ entry, onSearch }: { entry: LogEntry; onSearch: (search: string) => void }) {
  const { details } = entry;
  const found = LINKS.flatMap((link) => {
    const value = details.context[link.key] ?? details.data[link.key];
    return typeof value === 'string' && value && value.length <= MAX_SEARCH
      ? [{ ...link, value }]
      : [];
  });
  const status = details.data.status;
  return (
    <details className="group px-3 py-2 text-sm">
      <summary className="flex cursor-pointer flex-wrap items-baseline gap-x-2 gap-y-1">
        <time dateTime={entry.loggedAt} className="text-ink-subtle tabular-nums">
          {timeFormat.format(Date.parse(entry.loggedAt))}
        </time>
        <LevelLabel level={details.level} />
        <span className="text-ink-subtle">{details.service}</span>
        <span className="min-w-0 break-words">{details.message}</span>
        {typeof details.data.url === 'string' && (
          <span className="min-w-0 break-all text-ink-muted">
            {String(details.data.method ?? '')} {details.data.url}
            {typeof status === 'number' && ` → ${status}`}
          </span>
        )}
      </summary>
      <div className="mt-2 space-y-2">
        {found.length > 0 && (
          <div className="flex flex-wrap gap-x-4 gap-y-1">
            {found.map((link) => (
              <Button key={link.key} variant="link" onClick={() => onSearch(link.value)}>
                {link.label}
              </Button>
            ))}
          </div>
        )}
        <pre className="max-h-80 overflow-auto rounded-control bg-panel p-2 text-xs whitespace-pre-wrap break-all">
          {JSON.stringify({ context: details.context, data: details.data }, null, 2)}
        </pre>
      </div>
    </details>
  );
}
