/** A log level as a word on a tinted label (#153): never colour alone. */

const LEVEL_LABELS: Record<string, { text: string; className: string }> = {
  info: { text: 'Info', className: 'bg-panel text-ink-muted' },
  warn: { text: 'Warning', className: 'bg-amber-900/60 text-amber-200' },
  error: { text: 'Error', className: 'bg-red-900/60 text-red-300' },
  fatal: { text: 'Fatal', className: 'bg-red-900/60 text-red-300' },
};

/** The level as a word on a tinted label: never colour alone. */
export function LevelLabel({ level }: { level: string }) {
  const label = LEVEL_LABELS[level] ?? { text: level, className: 'bg-panel text-ink-muted' };
  return (
    <span className={`rounded px-1.5 py-0.5 text-xs font-semibold ${label.className}`}>
      {label.text}
    </span>
  );
}
