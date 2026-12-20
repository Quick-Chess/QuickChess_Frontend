/** A headline number (#101): label, value, an optional line under it, change and trend. */
import type { ReactNode } from 'react';
import { Sparkline } from '../charts/Sparkline.tsx';
import type { Change } from '../format.ts';

const ARROWS = { up: '↑', down: '↓', flat: '→' } as const;
const TONES = { up: 'text-green-400', down: 'text-red-400', flat: 'text-ink-subtle' } as const;

export function StatCard({
  label,
  value,
  detail,
  change,
  trend,
}: {
  label: string;
  value: ReactNode;
  detail?: ReactNode;
  change?: Change;
  trend?: number[];
}) {
  return (
    <div className="flex min-w-0 flex-col gap-1 rounded-card border border-line bg-sunken/40 p-4">
      <div className="text-sm text-ink-subtle">{label}</div>
      <div className="text-3xl font-semibold leading-tight">{value}</div>
      {detail && <div className="text-sm text-ink-muted">{detail}</div>}
      {change && (
        <div className={`text-xs ${TONES[change.direction]}`}>
          <span aria-hidden>{ARROWS[change.direction]} </span>
          {change.label}
        </div>
      )}
      {trend && <Sparkline values={trend} />}
    </div>
  );
}

/** A small labelled number inside a section. */
export function Figure({ label, value, hint }: { label: string; value: ReactNode; hint?: string }) {
  return (
    <div className="min-w-0">
      <div className="text-xl font-semibold">{value}</div>
      <div className="text-xs text-ink-subtle" title={hint}>
        {label}
      </div>
    </div>
  );
}
