/**
 * Joins class names, skipping empty ones, and lets later Tailwind classes win over earlier ones
 * of the same kind: cx('px-3 py-1', 'px-2') → 'py-1 px-2'. So a screen can adjust a kit
 * component with `className` without both values ending up in the page (where the CSS order,
 * not the class order, would decide).
 */
import { extendTailwindMerge } from 'tailwind-merge';

// The design tokens from src/index.css (@theme), so they merge like built-in values.
const merge = extendTailwindMerge({
  extend: {
    theme: {
      color: [
        'canvas',
        'panel',
        'sunken',
        'line',
        'line-strong',
        'ink',
        'ink-muted',
        'ink-subtle',
        'accent',
        'accent-strong',
        'accent-soft',
        'on-accent',
        'danger',
        'danger-strong',
        'success',
        'success-strong',
      ],
      radius: ['control', 'card'],
      spacing: ['card', 'dialog'],
    },
  },
});

export function cx(...classes: (string | false | null | undefined)[]): string {
  return merge(classes.filter(Boolean).join(' '));
}
