import type { ReactNode } from 'react';
import { Dumbbell, Pause } from 'lucide-react';
import type { Workout } from '@perstiva/core';
import { rest, type Rest } from '../lib/restTimer';
import { cx } from '../ui';
import { useNow } from './ElapsedTime';

/** A play triangle with all three corners equally far from the middle, so it looks centred in a circle. */
const StartIcon = () => (
  <svg viewBox="0 0 24 24" aria-hidden className="scale-115">
    <path
      d="M8.5 5.6v12.8L19.3 12Z"
      fill="currentColor"
      stroke="currentColor"
      strokeWidth="2.6"
      strokeLinejoin="round"
    />
  </svg>
);

const LENGTH = 2 * Math.PI * 29;

/** Runs clockwise from the top. */
const Ring = ({ value, brass }: { value: number; brass?: boolean }) => (
  <svg
    viewBox="0 0 62 62"
    className="absolute -inset-[5px] -rotate-90"
    fill="none"
    strokeWidth="4"
    aria-hidden
  >
    <circle cx="31" cy="31" r="29" stroke="color-mix(in oklab, var(--accent) 30%, var(--surface))" />
    <circle
      cx="31"
      cy="31"
      r="29"
      stroke={brass ? 'var(--gold)' : 'var(--accent)'}
      strokeLinecap="round"
      strokeDasharray={LENGTH}
      strokeDashoffset={LENGTH * (1 - value)}
      className={cx(
        'transition-[stroke-dashoffset,opacity]',
        brass ? 'duration-300 ease-linear' : 'duration-500',
      )}
      opacity={value > 0.005 ? 1 : 0}
    />
  </svg>
);
function RestRing({ rest: r }: { rest: Rest }) {
  const now = useNow(250);
  return <Ring brass value={Math.max(0, Math.min(1, (r.endsAt - now) / (r.totalSec * 1000)))} />;
}

/**
 * The plate in the middle of the bottom bar. Its ring counts down a rest, and otherwise fills as sets are
 * ticked off. With nothing under way, it ripples on days that have a workout waiting.
 */
export function StartDisc({ active, due }: { active?: Workout; due?: boolean }) {
  const resting = rest.use();
  const sets = active?.exercises.flatMap((e) => e.sets) ?? [];
  const done = sets.filter((s) => s.done).length;
  let icon: ReactNode = <StartIcon />;
  if (active) icon = active.pausedAt ? <Pause /> : <Dumbbell />;
  return (
    <span className="relative -mt-5 grid size-[52px] place-items-center transition-transform duration-150 group-active:scale-90">
      {!active && due && (
        <>
          <span className="absolute inset-0 rounded-full bg-accent opacity-0 motion-safe:animate-ripple" />
          <span className="absolute inset-0 rounded-full bg-accent opacity-0 [animation-delay:0.5s] motion-safe:animate-ripple" />
        </>
      )}
      {active && resting ? (
        <RestRing rest={resting} />
      ) : (
        <Ring value={active && sets.length ? done / sets.length : 0} />
      )}
      {/* The key replays the bounce when a workout starts, each set is ticked, and a rest ends. */}
      <span
        key={active ? `${done}${resting ? 'r' : ''}` : 'start'}
        className={cx(
          'relative grid size-full place-items-center rounded-full bg-accent text-accent-ink',
          active && 'animate-bump',
        )}
      >
        <span className="absolute inset-[5px] rounded-full border border-current opacity-30" />
        <span className="transition-transform duration-300 group-active:rotate-45 [&>svg]:size-6">
          {icon}
        </span>
      </span>
    </span>
  );
}
