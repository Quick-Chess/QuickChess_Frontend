/** A small label: an outcome (WON / LOST), a connection state. */
import type { ReactNode } from 'react';
import { cx } from './cx.ts';

export type BadgeTone = 'neutral' | 'accent' | 'success' | 'danger';

const TONES: Record<BadgeTone, string> = {
  neutral: 'bg-panel text-ink-muted',
  accent: 'bg-accent/20 text-accent-strong',
  success: 'bg-green-900/60 text-green-300',
  danger: 'bg-red-900/60 text-red-300',
};

export function Badge({
  tone = 'neutral',
  className,
  children,
}: {
  tone?: BadgeTone;
  className?: string;
  children: ReactNode;
}) {
  return (
    <span className={cx('rounded px-2 py-0.5 text-xs font-semibold', TONES[tone], className)}>
      {children}
    </span>
  );
}
