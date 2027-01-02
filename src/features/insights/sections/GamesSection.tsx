/** Games (#101): games over time, live and waiting, results, endings, length, busiest hours. */
import { BarList } from '../../../shared/charts/BarList.tsx';
import { ChartCard } from '../../../shared/charts/ChartCard.tsx';
import { busiestHours, heatGrid } from '../charts/heat.ts';
import { Heatmap } from '../charts/Heatmap.tsx';
import { SERIES } from '../../../shared/charts/palette.ts';
import { SegmentedBar } from '../charts/SegmentedBar.tsx';
import { TimeSeriesChart } from '../../../shared/charts/TimeSeriesChart.tsx';
import { activityPoints, livePoints, peak, sum } from '../derive.ts';
import {
  endReasonName,
  formatCount,
  formatPercent,
  formatStep,
  plural,
  RANGE_NAMES,
} from '../format.ts';
import type { InsightsSummary, InsightsTrends, Range } from '../model.ts';
import { Section } from '../../../shared/charts/Section.tsx';
import { Figure } from '../../../shared/charts/StatCard.tsx';

/** The backend counts half-moves (each side's move); players count full moves. */
const fullMoves = (halfMoves: number) => Math.max(1, Math.round(halfMoves / 2));

export function GamesSection({
  summary,
  trends,
  range,
  dimmed,
}: {
  summary: InsightsSummary;
  trends?: InsightsTrends;
  range: Range;
  dimmed: boolean;
}) {
  const g = summary.games;
  const activity = trends ? activityPoints(trends) : [];
  const live = trends ? livePoints(trends) : [];
  const step = trends?.bucketSeconds ?? 3600;
  const gamesInRange = sum(activity.map((p) => p.games ?? 0));
  const results = g.results30d;
  const resultsTotal = results.white + results.black + results.draw;
  const endings = Object.entries(g.endReasons30d)
    .map(([reason, value]) => ({ key: reason, label: endReasonName(reason), value: value ?? 0 }))
    .sort((a, b) => b.value - a.value);
  const endingsTotal = sum(endings.map((e) => e.value));
  const grid = trends ? heatGrid(trends.gamesByHour) : undefined;
  const busiest = grid ? busiestHours(grid) : [];
  return (
    <Section title="Games">
      <div className="grid grid-cols-2 gap-4 rounded-card border border-line bg-sunken/40 p-4 sm:grid-cols-5">
        <Figure label="Started today" value={formatCount(g.started.last24h)} />
        <Figure label="Started, 7 days" value={formatCount(g.started.last7d)} />
        <Figure label="Started, 30 days" value={formatCount(g.started.last30d)} />
        <Figure
          label="Median length"
          value={
            g.length30d
              ? `${plural(fullMoves(g.length30d.medianMoves), 'move')} · ${g.length30d.medianMinutes.toFixed(1)} min`
              : '—'
          }
          hint={
            g.length30d
              ? `Average ${plural(fullMoves(g.length30d.averageMoves), 'move')}, ${g.length30d.averageMinutes.toFixed(1)} minutes (30 days, games with a move; a move = white and black)`
              : 'No game with a move in 30 days'
          }
        />
        <Figure
          label="Rematches"
          value={formatPercent(g.rematchRate30d, 0)}
          hint="Share of the last 30 days' games that were a rematch"
        />
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        <ChartCard
          title={`Games started, last ${RANGE_NAMES[range]}`}
          summary={`${formatCount(gamesInRange)} games; busiest ${step >= 86_400 ? 'day' : 'hour'} had ${formatCount(peak(activity.map((p) => p.games ?? 0)))}.`}
          dimmed={dimmed}
          table={{
            columns: ['Time', 'Games'],
            rows: activity.map((p) => [formatStep(p.t, step, true), p.games ?? 0]),
          }}
        >
          <TimeSeriesChart
            label="Games started over time"
            data={activity}
            stepSeconds={step}
            series={[{ key: 'games', label: 'Games', color: SERIES[0] }]}
          />
        </ChartCard>
        <ChartCard
          title={`Live and waiting games, last ${RANGE_NAMES[range]}`}
          summary={
            live.length === 0
              ? 'Recorded every 5 minutes; the first points appear soon.'
              : `Now ${formatCount(g.live)} live and ${formatCount(g.waiting)} waiting; the limit is ${formatCount(g.maxLiveGames)}.`
          }
          dimmed={dimmed}
          table={{
            columns: ['Time', 'Live', 'Waiting'],
            rows: live.map((p) => [
              formatStep(p.t, 3600, true),
              p.liveGames ?? 0,
              p.waitingGames ?? 0,
            ]),
          }}
        >
          <TimeSeriesChart
            label="Live and waiting games over time"
            data={live}
            stepSeconds={trends?.liveStepSeconds ?? 300}
            series={[
              { key: 'liveGames', label: 'Live', color: SERIES[0] },
              { key: 'waitingGames', label: 'Waiting', color: SERIES[1] },
            ]}
          />
        </ChartCard>
        <ChartCard
          title="Results, last 30 days"
          summary={
            resultsTotal === 0
              ? 'No finished games yet.'
              : `White won ${formatPercent(results.white / resultsTotal, 0)}, black ${formatPercent(results.black / resultsTotal, 0)}, draws ${formatPercent(results.draw / resultsTotal, 0)}.`
          }
        >
          <SegmentedBar
            label="Results"
            parts={[
              { key: 'white', label: 'White won', value: results.white, color: SERIES[0] },
              { key: 'black', label: 'Black won', value: results.black, color: SERIES[1] },
              { key: 'draw', label: 'Draw', value: results.draw, color: SERIES[2] },
            ]}
          />
        </ChartCard>
        <ChartCard
          title="How games end, last 30 days"
          summary={
            endings.length === 0
              ? 'No finished games yet.'
              : `Most often: ${endings[0]!.label.toLowerCase()} (${formatPercent(endings[0]!.value / endingsTotal, 0)}).`
          }
          table={{
            columns: ['Ending', 'Games', 'Share'],
            rows: endings.map((e) => [e.label, e.value, formatPercent(e.value / endingsTotal, 0)]),
          }}
        >
          <BarList
            items={endings.map((e) => ({
              ...e,
              note: `(${formatPercent(e.value / endingsTotal, 0)})`,
            }))}
          />
        </ChartCard>
        <ChartCard
          className="lg:col-span-2"
          title="Busiest hours, last 4 weeks"
          summary={
            busiest.length === 0
              ? 'No games in the last 4 weeks.'
              : `Busiest: ${busiest
                  .slice(0, 3)
                  .map((b) => b.label)
                  .join(', ')} (your time).`
          }
          dimmed={dimmed}
          table={{
            columns: ['Weekday and hour', 'Games'],
            rows: busiest.map((b) => [b.label, b.value]),
          }}
        >
          {grid ? <Heatmap grid={grid} /> : <div className="h-40" />}
        </ChartCard>
      </div>
    </Section>
  );
}
