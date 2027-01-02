/**
 * "Live · updated 12 s ago", with Refresh (#153): how fresh a screen's numbers are. Says when
 * refreshing is paused: turned off, or the tab is hidden.
 */
import { formatAgo } from '../../../shared/charts/format.ts';
import { Button } from '../../../shared/ui/index.ts';

export function LiveStatus({
  updatedAt,
  now,
  visible,
  auto,
  fetching,
  onRefresh,
}: {
  /** When the shown numbers arrived (0: not yet). */
  updatedAt: number;
  now: number;
  visible: boolean;
  /** Refreshing on its own is switched on. */
  auto: boolean;
  fetching: boolean;
  onRefresh: () => void;
}) {
  const live = auto && visible;
  const ago = updatedAt === 0 ? '' : `updated ${formatAgo(now - updatedAt)}`;
  return (
    <div className="flex items-center gap-2 text-sm text-ink-subtle">
      <span
        aria-hidden
        className={
          live
            ? 'h-2 w-2 rounded-full bg-green-500 motion-safe:animate-pulse'
            : 'h-2 w-2 rounded-full bg-stone-500'
        }
      />
      <span role="status">
        {updatedAt === 0
          ? 'Loading…'
          : !auto
            ? `Not refreshing · ${ago}`
            : !visible
              ? 'Paused while this tab is hidden'
              : `Live · ${ago}`}
      </span>
      <Button variant="ghost" size="sm" onClick={onRefresh} disabled={fetching}>
        Refresh
      </Button>
    </div>
  );
}
