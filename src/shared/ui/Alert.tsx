/**
 * A message in a coloured box.
 *
 * Tones: error (a form or request failed), danger (urgent: you are disconnected), warning
 * (something to watch: your opponent is away), accent (good news, invitations, the result),
 * neutral (plain information).
 *
 * Screen readers: error, danger and warning are announced at once (`role="alert"`); accent and
 * neutral politely (`role="status"`). `announce={false}` for a box that is always on screen and
 * changes often (the game's status line), so it doesn't interrupt on every move.
 */
import type { ReactNode } from 'react';
import { cx } from './cx.ts';

export type AlertTone = 'error' | 'danger' | 'warning' | 'accent' | 'neutral';

const TONES: Record<AlertTone, string> = {
  error: 'bg-red-950 text-red-300',
  danger: 'bg-red-900/70 font-semibold text-red-100',
  warning: 'bg-accent/15 font-semibold text-accent-soft',
  accent: 'border border-amber-700/60 bg-amber-950/40 text-accent-soft',
  neutral: 'bg-panel text-ink',
};

const URGENT: Record<AlertTone, boolean> = {
  error: true,
  danger: true,
  warning: true,
  accent: false,
  neutral: false,
};

export interface AlertProps {
  tone?: AlertTone;
  /**
   * Screen readers: true (default) = by tone (see above); false = not announced; 'urgent' =
   * announced at once whatever the tone (e.g. "This game was closed").
   */
  announce?: boolean | 'urgent';
  /** Smaller text (inside forms and panels). Default true. */
  small?: boolean;
  className?: string;
  children: ReactNode;
}

export function Alert({
  tone = 'neutral',
  announce = true,
  small = true,
  className,
  children,
}: AlertProps) {
  // Nothing to say: render nothing (e.g. <Alert tone="error">{error}</Alert> with no error).
  if (children === undefined || children === null || children === false || children === '') {
    return null;
  }
  const role =
    announce === 'urgent' || (announce && URGENT[tone]) ? 'alert' : announce ? 'status' : undefined;
  return (
    <p
      role={role}
      className={cx('rounded-control px-3 py-2', small && 'text-sm', TONES[tone], className)}
    >
      {children}
    </p>
  );
}
