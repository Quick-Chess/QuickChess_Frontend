/**
 * Class names of the kit's looks, for elements that can't be the kit's component: a React Router
 * <Link> that looks like a button, a <ul> that looks like a card. (Kept out of the component
 * files so React's fast refresh keeps working.)
 */
import { cx } from './cx.ts';

export type ButtonVariant =
  'primary' | 'secondary' | 'danger' | 'success' | 'ghost' | 'option' | 'link';
export type ButtonSize = 'sm' | 'md';

const BASE =
  'inline-flex items-center justify-center gap-2 rounded-control text-sm transition-colors ' +
  'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent ' +
  'disabled:cursor-not-allowed disabled:opacity-60 ' +
  // Touch screens: at least 44 px tall, easy to hit with a thumb (#67).
  'pointer-coarse:min-h-11';

const VARIANTS: Record<ButtonVariant, string> = {
  primary: 'bg-accent font-semibold text-on-accent hover:bg-accent-strong disabled:hover:bg-accent',
  secondary: 'border border-line-strong text-ink hover:bg-panel disabled:hover:bg-transparent',
  danger: 'bg-danger font-semibold text-white hover:bg-danger-strong disabled:hover:bg-danger',
  success: 'bg-success font-semibold text-white hover:bg-success-strong disabled:hover:bg-success',
  ghost: 'text-ink-muted hover:bg-panel hover:text-accent-strong',
  /** Looks like a link inside text ("Go to page 1"); no padding. */
  link: 'text-accent-strong underline hover:text-accent',
  option:
    'border border-line-strong text-ink hover:bg-panel ' +
    'aria-pressed:border-accent aria-pressed:bg-accent/15 aria-pressed:text-accent-strong ' +
    'aria-[current=page]:border-accent aria-[current=page]:bg-accent/15 aria-[current=page]:text-accent-strong',
};

const SIZES: Record<ButtonSize, string> = {
  sm: 'px-3 py-1',
  md: 'px-4 py-2',
};

export interface ButtonStyle {
  variant?: ButtonVariant;
  size?: ButtonSize;
  /** Take the whole width of the parent (form buttons). */
  fullWidth?: boolean;
  className?: string;
}

/** The classes of a button, for elements that must stay links (<Link className=…>). */
export function buttonClassName({
  variant = 'secondary',
  size = 'md',
  fullWidth = false,
  className,
}: ButtonStyle = {}): string {
  return cx(
    BASE,
    VARIANTS[variant],
    variant !== 'link' && SIZES[size],
    fullWidth && 'w-full',
    className,
  );
}

export function cardClassName(className?: string): string {
  return cx('rounded-card border border-line bg-sunken/40', className);
}

/** A list of rows in a bordered box (current games, past games), one line between rows. */
export function listClassName(className?: string): string {
  return cx('divide-y divide-line overflow-hidden rounded-card border border-line', className);
}
