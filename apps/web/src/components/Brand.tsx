/** A plate on an upright, with the upright broken into sets. Also reads as a "P". */
export const Mark = ({ className }: { className?: string }) => (
  <svg
    viewBox="15 5 38 54"
    className={className}
    fill="none"
    stroke="currentColor"
    strokeWidth="7.5"
    aria-hidden
  >
    <circle cx="36" cy="25" r="12.25" />
    <path d="M19.5 9v23M19.5 36.5v8M19.5 49v6" />
  </svg>
);
export const Wordmark = ({ className = '' }: { className?: string }) => (
  <span className={`flex items-center gap-2.5 ${className}`}>
    <Mark className="h-6 text-accent" />
    <span className="text-lg font-semibold tracking-tight">Perstiva</span>
  </span>
);
