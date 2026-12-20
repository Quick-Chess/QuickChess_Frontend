/**
 * Ranked horizontal bars (#101): how games end, Android versions. Name on the left, a thin bar
 * (12 px, rounded end) and its value at the tip. One series, one colour: no legend.
 */
import { formatCount } from '../format.ts';
import { SERIES } from './palette.ts';

export interface BarItem {
  key: string;
  label: string;
  value: number;
  /** Shown after the value, e.g. "(12%)". */
  note?: string;
}

export function BarList({
  items,
  color = SERIES[0],
  format = formatCount,
}: {
  items: BarItem[];
  color?: string;
  format?: (value: number) => string;
}) {
  const max = Math.max(...items.map((i) => i.value), 0);
  if (max === 0) return <p className="text-sm text-ink-subtle">Nothing yet.</p>;
  return (
    <ul className="space-y-2">
      {items.map((item) => (
        <li
          key={item.key}
          className="grid grid-cols-[minmax(7rem,40%)_1fr] items-center gap-3 text-sm"
          title={`${item.label}: ${format(item.value)}${item.note ? ` ${item.note}` : ''}`}
        >
          <span className="truncate text-ink-muted">{item.label}</span>
          <span className="flex min-w-0 items-center gap-2">
            <span
              aria-hidden
              className="h-3 rounded-r"
              style={{ width: `${(item.value / max) * 85}%`, minWidth: 2, background: color }}
            />
            <span className="shrink-0 tabular-nums">
              {format(item.value)}
              {item.note && <span className="ml-1 text-ink-subtle">{item.note}</span>}
            </span>
          </span>
        </li>
      ))}
    </ul>
  );
}
