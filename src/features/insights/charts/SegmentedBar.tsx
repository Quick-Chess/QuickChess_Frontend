/**
 * One whole split into parts (#101): results (white / black / draw), clients. A tall bar
 * (28 px), each part its own block with its share printed inside when it fits, a legend with the
 * names below. Each block is focusable and names its part, count and share.
 */
import { formatCount, formatPercent } from '../format.ts';

export interface Part {
  key: string;
  label: string;
  value: number;
  color: string;
  /**
   * Text inside the coloured block. Near-black by default: white on the series colours is below
   * 4.5:1 for small text (axe, #114).
   */
  ink?: 'light' | 'dark';
}

export function SegmentedBar({ parts, label }: { parts: Part[]; label: string }) {
  const total = parts.reduce((sum, p) => sum + p.value, 0);
  if (total === 0) {
    return <p className="text-sm text-ink-subtle">Nothing yet.</p>;
  }
  const description = parts
    .map((p) => `${p.label} ${formatCount(p.value)} (${formatPercent(p.value / total, 0)})`)
    .join(', ');
  return (
    <div>
      <div className="flex h-7 gap-0.5" role="group" aria-label={`${label}: ${description}`}>
        {parts
          .filter((p) => p.value > 0)
          .map((p) => {
            const share = p.value / total;
            return (
              <div
                key={p.key}
                role="img"
                tabIndex={0}
                title={`${p.label}: ${formatCount(p.value)} (${formatPercent(share, 0)})`}
                aria-label={`${p.label}: ${formatCount(p.value)}, ${formatPercent(share, 0)}`}
                className="flex min-w-1 items-center overflow-hidden rounded px-2 text-xs font-semibold outline-offset-2 hover:brightness-110 focus-visible:outline-2 focus-visible:outline-accent"
                style={{
                  width: `${share * 100}%`,
                  background: p.color,
                  color: p.ink === 'light' ? '#ffffff' : '#0b0b0b',
                }}
              >
                {share >= 0.12 && <span aria-hidden>{formatPercent(share, 0)}</span>}
              </div>
            );
          })}
      </div>
      <ul className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-ink-subtle">
        {parts.map((p) => (
          <li key={p.key} className="flex items-center gap-1.5">
            <span aria-hidden className="h-2.5 w-2.5 rounded-sm" style={{ background: p.color }} />
            {p.label} <span className="text-ink tabular-nums">{formatCount(p.value)}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}
