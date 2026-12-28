/**
 * An on/off switch (`role="switch"`, `aria-checked`): the label is its name, and the track shows
 * the state beside it (never colour alone: the label's "On"/"Off" or the text says it too).
 */
import type { ReactNode } from 'react';
import { cx } from './cx.ts';

export function Switch(props: {
  checked: boolean;
  onChange(checked: boolean): void;
  children: ReactNode;
  disabled?: boolean;
  'aria-describedby'?: string;
  className?: string;
}) {
  const { checked } = props;
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-describedby={props['aria-describedby']}
      disabled={props.disabled}
      onClick={() => props.onChange(!checked)}
      className={cx(
        'inline-flex items-center gap-2 text-sm disabled:cursor-not-allowed disabled:opacity-60',
        props.className,
      )}
    >
      <span
        aria-hidden="true"
        className={cx(
          'inline-flex h-5 w-9 shrink-0 items-center rounded-full p-0.5 transition-colors',
          checked ? 'bg-accent' : 'bg-stone-600',
        )}
      >
        <span
          className={cx(
            'size-4 rounded-full bg-white transition-transform',
            checked && 'translate-x-4',
          )}
        />
      </span>
      {props.children}
    </button>
  );
}
