/**
 * An account's record at the top of Past games, over its saved games: two cards, vs people and
 * vs the computer (GET /me/stats?opponent=human|bot, #61). Kept apart so practice against the
 * computer doesn't change your record against people.
 *
 * A card shows once you have a counted game of that kind; nothing shows with none (the list below
 * already says so). Aborted games and assisted ones (takebacks or hints) don't count.
 */
import { useQuery } from '@tanstack/react-query';
import {
  gameKeys,
  gamesApi,
  type PlayerStats,
  type StatsOpponent,
} from '../../../entities/game/index.ts';
import { cardClassName } from '../../../shared/ui/index.ts';

/** Each record is asked for on its own; one failing hides only that card. */
function useRecord(opponent: StatsOpponent) {
  return useQuery({
    queryKey: gameKeys.stats(opponent),
    queryFn: () => gamesApi.stats(opponent),
    staleTime: 0, // asked again each time the page opens: a game may have just ended
  }).data;
}

export function YourRecord() {
  const people = useRecord('human');
  const computer = useRecord('bot');
  const shown = [
    people && people.played > 0 && { title: 'vs people', record: people },
    computer && computer.played > 0 && { title: 'vs computer', record: computer },
  ].filter((card): card is { title: string; record: PlayerStats } => !!card);

  if (shown.length === 0) return null;

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap gap-3">
        {shown.map(({ title, record }) => (
          <RecordCard key={title} title={title} record={record} />
        ))}
      </div>
      {computer && computer.played > 0 && (
        <p className="text-xs text-stone-400">
          Aborted games and games with takebacks or hints don&apos;t count.
        </p>
      )}
    </div>
  );
}

function RecordCard({ title, record }: { title: string; record: PlayerStats }) {
  return (
    <section aria-label={`Your record ${title}`} className={cardClassName('space-y-2 px-4 py-3')}>
      <h2 className="text-xs font-semibold uppercase tracking-wide text-stone-400">{title}</h2>
      <div className="flex flex-wrap gap-3">
        <Stat label="Games" value={record.played} />
        <Stat label="Won" value={record.wins} className="text-green-400" />
        <Stat label="Lost" value={record.losses} className="text-red-400" />
        <Stat label="Drawn" value={record.draws} className="text-stone-300" />
      </div>
    </section>
  );
}

function Stat({
  label,
  value,
  className = '',
}: {
  label: string;
  value: number;
  className?: string;
}) {
  return (
    <div className="min-w-14 text-center">
      <div className={`text-2xl font-semibold tabular-nums ${className}`}>{value}</div>
      <div className="text-xs uppercase tracking-wide text-stone-400">{label}</div>
    </div>
  );
}
