/**
 * /admin/bots (#175; GET /admin/bots): the saved games against the computer over 7 or 30 days
 * (the range in the address, ?range=30d): the totals, a table by opponent, and games per day.
 * Counts only, never a player. Days start at the admin's midnight.
 */
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { useSearchParams } from 'react-router';
import {
  adminApi,
  adminKeys,
  BOT_STATS_RANGES,
  useAdminAccessCheck,
  type BotGroupStats,
  type BotStats,
  type BotStatsRange,
} from '../../../entities/admin/index.ts';
import { ChartCard } from '../../../shared/charts/ChartCard.tsx';
import { formatCount, formatPercent, formatStep } from '../../../shared/charts/format.ts';
import { SERIES } from '../../../shared/charts/palette.ts';
import { Section } from '../../../shared/charts/Section.tsx';
import { StatCard } from '../../../shared/charts/StatCard.tsx';
import { TimeSeriesChart } from '../../../shared/charts/TimeSeriesChart.tsx';
import { toUserMessage } from '../../../shared/lib/errors.ts';
import { viewerUtcOffset } from '../../../shared/lib/utcOffset.ts';
import { Alert, Button, PageHeader, Spinner } from '../../../shared/ui/index.ts';
import { Table } from '../ui/Table.tsx';
import { characterName, levelName, useBotCharacters } from './botNames.ts';
import { gamesPerDay } from './perDay.ts';

const RANGE_NAMES: Record<BotStatsRange, string> = { '7d': '7 days', '30d': '30 days' };
const DEFAULT_RANGE: BotStatsRange = '7d';
const DAY_SECONDS = 86_400;

/** ?range=7d|30d; anything else reads as the default. */
function parseBotRange(value: string | null): BotStatsRange {
  return (BOT_STATS_RANGES as readonly string[]).includes(value ?? '')
    ? (value as BotStatsRange)
    : DEFAULT_RANGE;
}

/** 1.25 → "1.3"; null (no games) → "—". */
function formatAverage(value: number | null): string {
  return value === null ? '—' : value.toFixed(value >= 10 ? 0 : 1);
}

export function BotGamesPage() {
  const [params, setParams] = useSearchParams();
  const range = parseBotRange(params.get('range'));
  // Fixed for the page: the chart's days must be the ones the backend counted.
  const utcOffset = viewerUtcOffset();
  const stats = useQuery({
    queryKey: adminKeys.bots(range),
    queryFn: () => adminApi.bots(range, utcOffset),
    // A new range is loading: keep the old numbers, faded.
    placeholderData: keepPreviousData,
  });
  useAdminAccessCheck(stats.error);

  return (
    <section className="space-y-6">
      <PageHeader
        title="Bot games"
        description="Saved games against the computer: how they end, hints and takebacks. Counts only, no players."
        actions={
          <Button size="sm" onClick={() => void stats.refetch()} disabled={stats.isFetching}>
            Refresh
          </Button>
        }
      />
      <div role="group" aria-label="Time range" className="flex gap-1">
        {BOT_STATS_RANGES.map((r) => (
          <Button
            key={r}
            variant="option"
            size="sm"
            aria-pressed={range === r}
            // Each change is a step of its own in the history: Back undoes it.
            onClick={() => setParams({ range: r })}
          >
            {RANGE_NAMES[r]}
          </Button>
        ))}
      </div>

      {stats.isError && !stats.data && (
        <Alert tone="error">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span>Couldn't load the bot games: {toUserMessage(stats.error)}</span>
            <Button size="sm" onClick={() => void stats.refetch()}>
              Try again
            </Button>
          </div>
        </Alert>
      )}
      {stats.isError && stats.data && (
        <Alert tone="warning">Couldn't refresh: {toUserMessage(stats.error)}</Alert>
      )}

      {stats.data ? (
        <div className={stats.isPlaceholderData ? 'opacity-60 transition-opacity' : undefined}>
          {stats.data.totals.games === 0 ? (
            <p className="rounded-card border border-dashed border-line p-6 text-center text-ink-muted">
              No games against the computer in this range.
            </p>
          ) : (
            <BotNumbers stats={stats.data} utcOffset={utcOffset} answeredAt={stats.dataUpdatedAt} />
          )}
        </div>
      ) : (
        !stats.isError && <Spinner label="Loading the bot games…" />
      )}
    </section>
  );
}

function BotNumbers({
  stats,
  utcOffset,
  answeredAt,
}: {
  stats: BotStats;
  utcOffset: number;
  /** When the backend answered: the range ends then (today included). */
  answeredAt: number;
}) {
  const characters = useBotCharacters();
  const { totals } = stats;
  const days = gamesPerDay(stats.perDay, stats.from, answeredAt, utcOffset);
  const busiest = days.reduce((best, day) => (day.games > best.games ? day : best), days[0]!);

  return (
    <div className="space-y-6">
      <Section title="Totals">
        <div className="grid grid-cols-2 gap-3 md:grid-cols-3 lg:grid-cols-4">
          <StatCard label="Games" value={formatCount(totals.games)} />
          <StatCard
            label="Completion rate"
            value={formatPercent(totals.completionRate)}
            detail="Ended with a result"
          />
          <StatCard
            label="Abort rate"
            value={formatPercent(totals.abortRate)}
            detail={`${formatCount(totals.aborted)} aborted`}
          />
          <StatCard label="Player wins" value={formatCount(totals.playerWins)} />
          <StatCard label="Bot wins" value={formatCount(totals.botWins)} />
          <StatCard label="Draws" value={formatCount(totals.draws)} />
          <StatCard
            label="Hints per game"
            value={formatAverage(totals.averageHints)}
            detail={`${formatCount(totals.hintsUsed)} in all`}
          />
          <StatCard
            label="Takebacks per game"
            value={formatAverage(totals.averageTakebacks)}
            detail={`${formatCount(totals.takebacks)} in all`}
          />
          <StatCard
            label="Assisted"
            value={formatPercent(totals.assistedShare)}
            detail={`${formatCount(totals.assisted)} games used a hint or a takeback`}
          />
        </div>
      </Section>

      <Section title="By opponent">
        <Table
          caption="Bot games by opponent, most played first"
          columns={[
            'Opponent',
            'Games',
            'Completed',
            'Aborted',
            'Player wins',
            'Bot wins',
            'Draws',
            'Hints per game',
            'Takebacks per game',
            'Assisted',
          ]}
        >
          {stats.byOpponent.map((row) => {
            const name = `${characterName(row.characterId, characters)} · ${levelName(row.level)}`;
            return (
              <tr key={`${row.characterId ?? ''}-${row.level ?? ''}`}>
                <th scope="row" className="px-3 py-1.5 font-medium">
                  {name}
                </th>
                <GroupCells group={row} />
              </tr>
            );
          })}
        </Table>
      </Section>

      <ChartCard
        title="Games per day"
        summary={`${formatCount(totals.games)} games in ${RANGE_NAMES[stats.range]}; the busiest day, ${formatStep(busiest.t, DAY_SECONDS)}, had ${formatCount(busiest.games)}.`}
        table={{
          columns: ['Day', 'Games'],
          rows: days.map((day) => [formatStep(day.t, DAY_SECONDS), day.games]),
        }}
      >
        <TimeSeriesChart
          label="Bot games started per day"
          data={days}
          series={[{ key: 'games', label: 'Games', color: SERIES[0] }]}
          stepSeconds={DAY_SECONDS}
        />
      </ChartCard>
    </div>
  );
}

function GroupCells({ group }: { group: BotGroupStats }) {
  const cell = 'px-3 py-1.5 tabular-nums';
  return (
    <>
      <td className={cell}>{formatCount(group.games)}</td>
      <td className={cell}>{formatPercent(group.completionRate)}</td>
      <td className={cell}>
        {formatPercent(group.abortRate)} ({formatCount(group.aborted)})
      </td>
      <td className={cell}>{formatCount(group.playerWins)}</td>
      <td className={cell}>{formatCount(group.botWins)}</td>
      <td className={cell}>{formatCount(group.draws)}</td>
      <td className={cell}>{formatAverage(group.averageHints)}</td>
      <td className={cell}>{formatAverage(group.averageTakebacks)}</td>
      <td className={cell}>{formatPercent(group.assistedShare)}</td>
    </>
  );
}
