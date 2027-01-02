/**
 * /admin, the Overview (#153): this server's numbers right now (GET /admin/live), the bot engine
 * and bot games included (#175). Refreshed every
 * 10 s while the tab is visible ("Refresh every 10 s", on by default), and by hand.
 */
import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import {
  adminApi,
  adminKeys,
  useAdminAccessCheck,
  type AdminLive,
} from '../../../entities/admin/index.ts';
import {
  formatAgo,
  formatCount,
  formatDuration,
  formatPercent,
  plural,
} from '../../../shared/charts/format.ts';
import { Section } from '../../../shared/charts/Section.tsx';
import { StatCard } from '../../../shared/charts/StatCard.tsx';
import { toUserMessage } from '../../../shared/lib/errors.ts';
import { useNow, usePageVisible } from '../../../shared/lib/liveClock.ts';
import { Alert, Button, PageHeader, Spinner, Switch } from '../../../shared/ui/index.ts';
import { LiveStatus } from '../ui/LiveStatus.tsx';
import { BotSection } from './BotSection.tsx';

export const LIVE_EVERY_MS = 10_000;

const startedFormat = new Intl.DateTimeFormat(undefined, {
  dateStyle: 'medium',
  timeStyle: 'short',
});

export function OverviewPage() {
  const [auto, setAuto] = useState(true);
  const live = useQuery({
    queryKey: adminKeys.live(),
    queryFn: () => adminApi.live(),
    // Paused while the tab is hidden (TanStack's default), refreshed when it comes back.
    refetchInterval: auto ? LIVE_EVERY_MS : false,
    refetchOnWindowFocus: auto,
    staleTime: LIVE_EVERY_MS,
  });
  useAdminAccessCheck(live.error);
  const now = useNow();
  const visible = usePageVisible();

  return (
    <section className="space-y-6">
      <PageHeader title="Overview" description="This server's games and players right now." />
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <Switch checked={auto} onChange={setAuto}>
          Refresh every 10 s
        </Switch>
        <LiveStatus
          updatedAt={live.dataUpdatedAt}
          now={now}
          visible={visible}
          auto={auto}
          fetching={live.isFetching}
          onRefresh={() => void live.refetch()}
        />
      </div>

      {live.isError && !live.data && (
        <Alert tone="error">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span>Couldn't load the numbers: {toUserMessage(live.error)}</span>
            <Button size="sm" onClick={() => void live.refetch()}>
              Try again
            </Button>
          </div>
        </Alert>
      )}
      {live.isError && live.data && (
        <Alert tone="warning">
          Couldn't refresh: showing the numbers from {formatAgo(now - live.dataUpdatedAt)}.
        </Alert>
      )}

      {live.data ? (
        <LiveNumbers live={live.data} now={now} />
      ) : (
        !live.isError && <Spinner label="Loading the numbers…" />
      )}
    </section>
  );
}

function LiveNumbers({ live, now }: { live: AdminLive; now: number }) {
  const { games } = live;
  const inMemory = games.waiting + games.active;
  const startedAt = Date.parse(live.serverStartedAt);
  return (
    <>
      <Section title="Games">
        <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
          <StatCard
            label="Live games"
            value={formatCount(inMemory)}
            detail={`of ${formatCount(games.maxLiveGames)} allowed (${formatPercent(
              games.maxLiveGames > 0 ? inMemory / games.maxLiveGames : null,
            )})`}
          />
          <StatCard label="Being played" value={formatCount(games.active)} />
          <StatCard label="Waiting for an opponent" value={formatCount(games.waiting)} />
          <StatCard
            label="Public games"
            value={formatCount(games.publicGames)}
            detail="Anyone signed in may watch"
          />
        </div>
      </Section>
      <Section title="People">
        <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
          <StatCard
            label="Players with a game open"
            value={formatCount(live.playersInGames.players)}
            detail={`Connected to a game now, on ${plural(live.playersInGames.connections, 'connection')}`}
          />
          <StatCard label="Spectators" value={formatCount(live.spectators)} />
        </div>
      </Section>
      <Section title="Since the server started">
        <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
          <StatCard
            label="Server up for"
            value={formatDuration(Math.max(0, (now - startedAt) / 1000))}
            detail={`Started ${startedFormat.format(startedAt)}`}
          />
          <StatCard label="Games started" value={formatCount(games.startedSinceServerStart)} />
          <StatCard label="Games finished" value={formatCount(games.finishedSinceServerStart)} />
        </div>
      </Section>
      <BotSection bots={live.bots} />
    </>
  );
}
