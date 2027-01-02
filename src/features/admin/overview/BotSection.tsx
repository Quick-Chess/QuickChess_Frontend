/**
 * The Overview's bot numbers (#175; GET /admin/live → bots): the engine, the bot games being
 * played, and those started in the last 24 hours. Refreshed with the rest of the Overview.
 * Admin only: not on Insights (decided 25 Dec 2026).
 */
import type { BotLive } from '../../../entities/admin/index.ts';
import { BarList } from '../../../shared/charts/BarList.tsx';
import { formatCount, formatPercent } from '../../../shared/charts/format.ts';
import { Section } from '../../../shared/charts/Section.tsx';
import { StatCard } from '../../../shared/charts/StatCard.tsx';
import { StatusPill } from '../../../shared/charts/StatusPill.tsx';
import {
  characterName,
  compareLevelKeys,
  engineStatus,
  levelName,
  useBotCharacters,
} from '../bots/botNames.ts';

export function BotSection({ bots }: { bots: BotLive }) {
  const characters = useBotCharacters();
  const { engine, games, last24h } = bots;
  const { status, label } = engineStatus(bots);

  const byLevel = Object.entries(last24h.startedByLevel)
    .sort(([a], [b]) => compareLevelKeys(a, b))
    .map(([key, value]) => ({ key, label: levelName(key), value }));
  const byCharacter = Object.entries(last24h.startedByCharacter)
    .sort(([a, x], [b, y]) => y - x || a.localeCompare(b))
    .map(([key, value]) => ({ key, label: characterName(key, characters), value }));

  return (
    <>
      <Section title="Games against the computer">
        <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
          <StatCard
            label="Engine"
            value={<StatusPill status={status} label={label} />}
            detail={
              <>
                <span className="block">{engine.version ?? `${engine.kind}, not started yet`}</span>
                {engine.reason && <span className="block">{engine.reason}</span>}
                {!bots.enabled && <span className="block">Bot games are turned off.</span>}
              </>
            }
          />
          <StatCard
            label="Engine processes busy"
            value={`${formatCount(engine.busy)} of ${formatCount(engine.started)}`}
            detail={`${formatCount(engine.started)} of ${formatCount(engine.size)} started`}
          />
          <StatCard
            label="Moves waiting"
            value={formatCount(engine.queued)}
            detail="For a free engine process"
          />
          <StatCard
            label="Engine restarts"
            value={`${formatCount(engine.restartsLastMinute)} in the last minute`}
            detail={`${formatCount(engine.restartsLast24h)} in the last 24 hours`}
          />
          <StatCard
            label="Bot games now"
            value={formatCount(games.active)}
            detail={`of ${formatCount(games.maxBotGames)} allowed (${formatPercent(
              games.maxBotGames > 0 ? games.active / games.maxBotGames : null,
            )})`}
          />
          <StatCard
            label="Moves being searched"
            value={formatCount(games.searching)}
            detail="The computer thinking now"
          />
        </div>
      </Section>
      <Section title="Games against the computer, last 24 hours">
        <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
          <StatCard
            label="Started"
            value={formatCount(last24h.started)}
            detail="Saved games, and those being played"
          />
          <StatCard
            label="Aborted"
            value={formatCount(last24h.aborted)}
            detail={`${formatPercent(
              last24h.started > 0 ? last24h.aborted / last24h.started : null,
            )} of those started; the logs say why`}
          />
        </div>
        <div className="grid gap-6 md:grid-cols-2">
          <ByGroup title="Started by level" items={byLevel} />
          <ByGroup title="Started by character" items={byCharacter} />
        </div>
      </Section>
    </>
  );
}

function ByGroup({
  title,
  items,
}: {
  title: string;
  items: { key: string; label: string; value: number }[];
}) {
  const total = items.reduce((sum, item) => sum + item.value, 0);
  return (
    <div className="space-y-2" role="group" aria-label={title}>
      <h3 className="text-sm font-medium text-ink-muted">{title}</h3>
      {items.length === 0 ? (
        <p className="text-sm text-ink-subtle">
          No games against the computer in the last 24 hours.
        </p>
      ) : (
        <BarList
          items={items.map((item) => ({
            ...item,
            note: `(${formatPercent(item.value / total)})`,
          }))}
        />
      )}
    </div>
  );
}
