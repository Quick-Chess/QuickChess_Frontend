/** A small chip: "this side is the computer" (#60, #61). Named "Computer" for screen readers. */
export function ComputerIcon({ className = 'h-5 w-5' }: { className?: string }) {
  return (
    <svg
      role="img"
      aria-label="Computer"
      viewBox="0 0 24 24"
      className={`${className} shrink-0 text-stone-300`}
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
    >
      <rect x="6" y="6" width="12" height="12" rx="2" />
      <rect x="9.5" y="9.5" width="5" height="5" rx="0.5" />
      <path d="M9 3v3M15 3v3M9 18v3M15 18v3M3 9h3M3 15h3M18 9h3M18 15h3" />
    </svg>
  );
}
