/**
 * /insights (GitHub issue #101): how QuickChess is doing, for logged-in players. Data from
 * backend #106; refreshed every 15 s (trends every 60 s) while the tab is visible.
 *
 * Layout: the range and live status in one row above everything they scope, the headline
 * numbers, then Players, Games, Server health and Apps & devices.
 */
import { useState } from 'react';
import { toUserMessage } from '../../shared/lib/errors.ts';
import { Alert, Button, PageHeader } from '../../shared/ui/index.ts';
import { formatAgo, RANGE_NAMES } from './format.ts';
import { RANGES, type Range } from './model.ts';
import { AppsSection } from './sections/AppsSection.tsx';
import { GamesSection } from './sections/GamesSection.tsx';
import { Headline } from './sections/Headline.tsx';
import { PlayersSection } from './sections/PlayersSection.tsx';
import { ServerSection } from './sections/ServerSection.tsx';
import { useInsightsSummary, useInsightsTrends, useNow, usePageVisible } from './useInsights.ts';

export default function InsightsPage() {
  const [range, setRange] = useState<Range>('24h');
  const summary = useInsightsSummary();
  const trends = useInsightsTrends(range);
  const now = useNow();
  const visible = usePageVisible();
  // A new range is loading: keep the old charts, faded (placeholderData).
  const dimmed = trends.isPlaceholderData;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Insights"
        description="How QuickChess is doing: players, games, the server and the apps. Counts only, no names."
      />

      <div className="flex flex-wrap items-center gap-3">
        <div role="group" aria-label="Time range" className="flex gap-1">
          {RANGES.map((r) => (
            <Button
              key={r}
              variant="option"
              size="sm"
              aria-pressed={range === r}
              onClick={() => setRange(r)}
            >
              {RANGE_NAMES[r]}
            </Button>
          ))}
        </div>
        <LiveStatus
          updatedAt={summary.dataUpdatedAt}
          now={now}
          visible={visible}
          fetching={summary.isFetching}
          onRefresh={() => {
            void summary.refetch();
            void trends.refetch();
          }}
        />
      </div>

      {summary.isError && !summary.data && (
        <Alert tone="error">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span>Couldn't load the insights: {toUserMessage(summary.error)}</span>
            <Button size="sm" onClick={() => void summary.refetch()}>
              Try again
            </Button>
          </div>
        </Alert>
      )}
      {summary.isError && summary.data && (
        <Alert tone="warning">
          Couldn't refresh: showing the numbers from {formatAgo(now - summary.dataUpdatedAt)}.
        </Alert>
      )}
      {trends.isError && !trends.data && (
        <Alert tone="warning">
          The charts over time couldn't load: {toUserMessage(trends.error)}
        </Alert>
      )}

      {summary.data ? (
        <>
          <Headline summary={summary.data} trends={trends.data} range={range} />
          <PlayersSection
            summary={summary.data}
            trends={trends.data}
            range={range}
            dimmed={dimmed}
          />
          <GamesSection summary={summary.data} trends={trends.data} range={range} dimmed={dimmed} />
          <ServerSection
            summary={summary.data}
            trends={trends.data}
            range={range}
            dimmed={dimmed}
          />
          <AppsSection summary={summary.data} />
        </>
      ) : (
        !summary.isError && <InsightsSkeleton />
      )}
    </div>
  );
}

function LiveStatus({
  updatedAt,
  now,
  visible,
  fetching,
  onRefresh,
}: {
  updatedAt: number;
  now: number;
  visible: boolean;
  fetching: boolean;
  onRefresh: () => void;
}) {
  return (
    <div className="flex items-center gap-2 text-sm text-ink-subtle">
      <span
        aria-hidden
        className={
          visible
            ? 'h-2 w-2 rounded-full bg-green-500 motion-safe:animate-pulse'
            : 'h-2 w-2 rounded-full bg-stone-500'
        }
      />
      <span role="status">
        {!visible
          ? 'Paused while this tab is hidden'
          : updatedAt === 0
            ? 'Loading…'
            : `Live · updated ${formatAgo(now - updatedAt)}`}
      </span>
      <Button variant="ghost" size="sm" onClick={onRefresh} disabled={fetching}>
        Refresh
      </Button>
    </div>
  );
}

/** Placeholder blocks with the page's shape while the first answer loads. */
export function InsightsSkeleton() {
  const block = 'rounded-card border border-line bg-sunken/40 motion-safe:animate-pulse';
  return (
    <div className="space-y-6" aria-busy="true" aria-label="Loading the insights">
      <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-5">
        {Array.from({ length: 5 }, (_, i) => (
          <div key={i} className={`h-32 ${block}`} />
        ))}
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        {Array.from({ length: 4 }, (_, i) => (
          <div key={i} className={`h-64 ${block}`} />
        ))}
      </div>
    </div>
  );
}
