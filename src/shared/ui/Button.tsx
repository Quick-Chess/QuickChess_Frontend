/**
 * Buttons, and the same look for links (`buttonClassName` on a React Router <Link>).
 *
 * Variants: primary (the one main action), secondary (everything else), danger (resign, cancel
 * a game), success (Play again), ghost (header icons), option (one of several choices, selected
 * with aria-pressed). `busy`: disabled, `aria-busy` and a spinner, while an action runs.
 */
import type { ButtonHTMLAttributes, Ref } from 'react';
import { buttonClassName, type ButtonStyle } from './classes.ts';
import { Spinner } from './Spinner.tsx';

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement>, ButtonStyle {
  /** An action is running: disabled, with a spinner. */
  busy?: boolean;
  /** React 19 passes refs as props (dialogs focus their cancel button). */
  ref?: Ref<HTMLButtonElement>;
}

export function Button({
  variant,
  size,
  fullWidth,
  className,
  busy = false,
  disabled,
  type = 'button',
  children,
  ...rest
}: ButtonProps) {
  return (
    <button
      {...rest}
      // Default "button", not the browser's "submit": a form's submit button says so.
      type={type}
      disabled={busy || disabled}
      aria-busy={busy || undefined}
      className={buttonClassName({ variant, size, fullWidth, className })}
    >
      {busy && <Spinner />}
      {children}
    </button>
  );
}
