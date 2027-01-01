/** Apps & devices (#101): website vs apps, Android versions, the minimum-version helper. */
import { useId, useState } from 'react';
import { BarList } from '../../../shared/charts/BarList.tsx';
import { ChartCard } from '../../../shared/charts/ChartCard.tsx';
import { SERIES } from '../../../shared/charts/palette.ts';
import { SegmentedBar } from '../charts/SegmentedBar.tsx';
import { playersBelow, sum } from '../derive.ts';
import { CLIENT_NAMES, formatCount, formatPercent, plural } from '../format.ts';
import { CLIENTS, type InsightsSummary } from '../model.ts';
import { Section } from '../../../shared/charts/Section.tsx';

export function AppsSection({ summary }: { summary: InsightsSummary }) {
  const { apps, players } = summary;
  const parts = (counts: Record<(typeof CLIENTS)[number], number>) =>
    CLIENTS.map((client, i) => ({
      key: client,
      label: CLIENT_NAMES[client],
      value: counts[client],
      color: SERIES[i]!,
    }));
  const requests = sum(Object.values(apps.requestsLastHourByClient));
  const androidPlayers = sum(apps.androidVersions.map((v) => v.players));
  return (
    <Section title="Apps & devices">
      <div className="grid gap-4 lg:grid-cols-2">
        <ChartCard
          title="Requests by client, last hour"
          summary={
            requests === 0
              ? 'No requests in the last hour.'
              : `${formatPercent(apps.requestsLastHourByClient.android / requests, 0)} from the Android app, ${formatPercent(apps.requestsLastHourByClient['home-screen'] / requests, 0)} from the Home Screen app.`
          }
        >
          <SegmentedBar label="Requests by client" parts={parts(apps.requestsLastHourByClient)} />
        </ChartCard>
        <ChartCard
          title="Players online by client"
          summary={`${plural(sum(Object.values(players.onlineByClient)), 'player')} called the API in the last 5 minutes.`}
        >
          <SegmentedBar label="Players online by client" parts={parts(players.onlineByClient)} />
        </ChartCard>
        <ChartCard
          title="Android app versions, last 7 days"
          summary={
            androidPlayers === 0
              ? 'No player used the Android app in the last 7 days.'
              : `${plural(androidPlayers, 'player')}; newest ${apps.androidVersions[0]!.version}.`
          }
          table={{
            columns: ['Version', 'Players'],
            rows: apps.androidVersions.map((v) => [v.version, v.players]),
          }}
        >
          <BarList
            color={SERIES[2]}
            items={apps.androidVersions.map((v) => ({
              key: v.version,
              label: v.version,
              value: v.players,
            }))}
          />
        </ChartCard>
        <MinimumVersionHelper summary={summary} />
      </div>
    </Section>
  );
}

/** "What if the minimum version were X": who would be asked to update the app. */
function MinimumVersionHelper({ summary }: { summary: InsightsSummary }) {
  const { androidVersions, minAndroidVersion } = summary.apps;
  const [candidate, setCandidate] = useState(androidVersions[0]?.version ?? '');
  const selectId = useId();
  const affected = candidate ? playersBelow(androidVersions, candidate) : undefined;
  return (
    <ChartCard
      title="Minimum Android version"
      summary={
        minAndroidVersion
          ? `The server asks apps older than ${minAndroidVersion} to update.`
          : 'No minimum is set: every app version is served.'
      }
    >
      {androidVersions.length === 0 ? (
        <p className="text-sm text-ink-subtle">No app versions seen yet.</p>
      ) : (
        <div className="space-y-2 text-sm">
          <label htmlFor={selectId} className="block text-ink-muted">
            If the minimum were
          </label>
          <select
            id={selectId}
            value={candidate}
            onChange={(event) => setCandidate(event.target.value)}
            className="rounded-control border border-line-strong bg-panel px-3 py-1.5 pointer-coarse:min-h-11"
          >
            {androidVersions.map((v) => (
              <option key={v.version} value={v.version}>
                {v.version}
              </option>
            ))}
          </select>
          {affected && (
            <p aria-live="polite">
              <strong className="text-lg">{formatCount(affected.players)}</strong>{' '}
              {affected.players === 1 ? 'player' : 'players'} ({formatPercent(affected.share, 0)})
              seen in the last 7 days would be asked to update.
            </p>
          )}
        </div>
      )}
    </ChartCard>
  );
}
