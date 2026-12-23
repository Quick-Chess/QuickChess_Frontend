/**
 * An account's win/loss record at the top of Past games, over its saved games
 * (GET /me/stats).
 * Nothing is shown with no games yet (the list below already says so).
 */
import { useQuery } from '@tanstack/react-query';
import { gameKeys, gamesApi } from '../../../entities/game/index.ts';
import { cardClassName } from '../../../shared/ui/index.ts';

export function YourRecord() {
  // A convenience: if it fails, nothing is shown and the page works the same.
  const { data: record } = useQuery({
    queryKey: gameKeys.stats('human'),
    queryFn: () => gamesApi.stats('human'),
    staleTime: 0, // asked again each time the page opens: a game may have just ended
  });

  if (!record || record.played === 0) return null;

  return (
    <div className="flex flex-wrap gap-3" aria-label="Your record">
      <Stat label="Games" value={record.played} />
      <Stat label="Won" value={record.wins} className="text-green-400" />
      <Stat label="Lost" value={record.losses} className="text-red-400" />
      <Stat label="Drawn" value={record.draws} className="text-stone-300" />
    </div>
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
    <div className={cardClassName('min-w-20 px-4 py-2 text-center')}>
      <div className={`text-2xl font-semibold tabular-nums ${className}`}>{value}</div>
      <div className="text-xs uppercase tracking-wide text-stone-400">{label}</div>
    </div>
  );
}
