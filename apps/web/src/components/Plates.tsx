import type { CSSProperties, ReactNode } from 'react';
import { cx } from '../ui';

const clamp = (n: number) => Math.max(0, Math.min(1, n));

/** Progress as plates going onto a bar from the inside out, the way you'd load one. */
export function Barbell({
  value,
  label,
  plates = 6,
  colour,
  className,
}: {
  value: number;
  label: string;
  /** On each side. */
  plates?: number;
  colour?: string;
  className?: string;
}) {
  const side = (left: boolean) => (
    <span className={cx('relative flex h-full items-center gap-0.5', left && 'flex-row-reverse')}>
      <span className="h-3 w-1 rounded-[1px] bg-ink-2" />
      {Array.from({ length: plates }, (_, i) => (
        <span
          key={i}
          className="flex h-full w-2 overflow-hidden rounded-[3px] bg-[color-mix(in_oklab,var(--ink)_13%,var(--surface))] sm:w-2.5"
        >
          <span
            className={cx(
              'block h-full bg-(--plate,var(--accent)) transition-[width] duration-700 ease-out',
              left && 'ml-auto',
            )}
            style={{ width: `${clamp(value * plates - i) * 100}%` }}
          />
        </span>
      ))}
      <span className="w-1.5" />
    </span>
  );
  return (
    <span
      role="progressbar"
      aria-label={label}
      aria-valuenow={Math.round(clamp(value) * 100)}
      aria-valuemin={0}
      aria-valuemax={100}
      className={cx('relative flex h-7 items-center justify-between', className)}
      style={colour ? ({ '--plate': colour } as CSSProperties) : undefined}
    >
      <span className="absolute inset-x-0 h-1.5 rounded-full bg-ink-3/60" />
      {side(true)}
      {side(false)}
    </span>
  );
}

/** A plate seen face on. Anything inside takes the place of the hole for the bar. */
export const Disc = ({
  on,
  dashed,
  className,
  children,
}: {
  on: boolean;
  dashed?: boolean;
  className?: string;
  children?: ReactNode;
}) => (
  <span
    className={cx(
      'relative grid shrink-0 place-items-center rounded-full',
      dashed
        ? 'border border-dashed border-ink-3 text-ink-2'
        : on
          ? 'bg-accent text-accent-ink'
          : 'bg-raised text-ink-3',
      className,
    )}
  >
    {!dashed && <span className="absolute inset-[13%] rounded-full border border-current opacity-35" />}
    {children ?? <span className="size-[28%] rounded-full bg-surface" />}
  </span>
);

const GRIP = 'M88.7 48.3A116 116 0 0 1 211.3 48.3';

/** The plate behind the next workout, with grip holes like the ones at a gym. */
export const BigPlate = ({ className }: { className?: string }) => (
  <svg viewBox="0 0 300 300" className={className} aria-hidden fill="none">
    <circle cx="150" cy="150" r="148" fill="var(--iron)" />
    <circle cx="150" cy="150" r="141" stroke="var(--iron-edge)" strokeWidth="2.5" />
    {[0, 120, 240].map((turn) => (
      <g key={turn} transform={`rotate(${turn + 90} 150 150)`} strokeLinecap="round">
        <path d={GRIP} stroke="var(--iron-edge)" strokeWidth="27" />
        <path d={GRIP} stroke="var(--surface)" strokeWidth="22" />
      </g>
    ))}
    <circle cx="150" cy="150" r="90" fill="var(--iron-dish)" stroke="var(--iron-edge)" strokeWidth="2.5" />
  </svg>
);
