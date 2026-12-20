/**
 * Text inputs. `Field` = a label, the input and its error, linked for screen readers
 * (`aria-invalid`, `aria-describedby`). The id is generated unless given.
 */
import { useId, type InputHTMLAttributes, type Ref } from 'react';
import { cx } from './cx.ts';

export interface InputProps extends InputHTMLAttributes<HTMLInputElement> {
  invalid?: boolean;
  ref?: Ref<HTMLInputElement>;
}

export function Input({ invalid = false, className, ...input }: InputProps) {
  return (
    <input
      {...input}
      aria-invalid={invalid || undefined}
      className={cx(
        'w-full rounded-control border bg-panel px-3 py-2 text-ink outline-none focus:ring-2 focus:ring-accent',
        invalid ? 'border-red-500' : 'border-line-strong',
        className,
      )}
    />
  );
}

export interface FieldProps extends InputHTMLAttributes<HTMLInputElement> {
  label: string;
  /** Shown under the input (e.g. the server's validation message for this field). */
  error?: string;
}

export function Field({ label, error, id, className, ...input }: FieldProps) {
  const generatedId = useId();
  const inputId = id ?? generatedId;
  const errorId = `${inputId}-error`;
  return (
    <div className="space-y-1">
      <label htmlFor={inputId} className="block text-sm font-medium text-ink-muted">
        {label}
      </label>
      <Input
        {...input}
        id={inputId}
        invalid={Boolean(error)}
        aria-describedby={error ? errorId : undefined}
        className={className}
      />
      {error && (
        <p id={errorId} className="text-sm text-red-400">
          {error}
        </p>
      )}
    </div>
  );
}
