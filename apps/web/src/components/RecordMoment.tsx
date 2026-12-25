import { useEffect, useState } from 'react';
import { Trophy } from 'lucide-react';
import { formatWeight, fromKg, type RecordKind, type SetRecord, type Unit } from '@perstiva/core';

/** Shorter than the usual names, to fit beside the numbers on a small phone. */
const LABEL: Record<RecordKind, string> = {
  weight: 'Heaviest',
  reps: 'Most reps',
  e1rm: 'Est. 1RM',
  volume: 'Volume',
};

const COUNT_MS = 650;
const DELAY_MS = 200;

/** Runs from one number to another, slowing as it arrives. */
function useCount(from: number, to: number): number {
  const [still] = useState(() => matchMedia('(prefers-reduced-motion: reduce)').matches);
  const [n, setN] = useState(still ? to : from);
  useEffect(() => {
    if (still) return;
    const start = performance.now() + DELAY_MS;
    let frame = 0;
    const step = (now: number) => {
      const t = Math.min(1, Math.max(0, now - start) / COUNT_MS);
      setN(from + (to - from) * (1 - (1 - t) ** 3));
      if (t < 1) frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame);
  }, [still, from, to]);
  return n;
}

/**
 * Covers a set's numbers for a moment when it beats a record, then uncovers them.
 * It never takes taps or moves anything, so the next set can be ticked straight through it.
 */
export function RecordMoment({
  record: r,
  unit,
  onEnd,
}: {
  record: SetRecord;
  unit: Unit;
  onEnd: () => void;
}) {
  const reps = r.kind === 'reps';
  const show = (n: number) => (reps ? n : fromKg(n, unit));
  const from = show(r.previous);
  const to = show(r.value);
  const n = useCount(from, to);
  const final = reps ? String(to) : formatWeight(r.value, unit, r.kind === 'e1rm' ? 1 : 2);
  const places = final.split('.')[1]?.length ?? 0;
  return (
    <span
      aria-hidden
      onAnimationEnd={(e) => e.target === e.currentTarget && onEnd()}
      className="pointer-events-none absolute inset-y-0 right-13 left-0 z-10 flex animate-moment items-center gap-2 overflow-hidden rounded-lg bg-gold px-3 text-gold-ink"
    >
      <span className="absolute inset-y-0 -left-1/3 w-1/3 animate-shine bg-linear-to-r from-transparent via-gold-shine to-transparent" />
      <Trophy className="size-5 shrink-0 animate-tick max-[23rem]:hidden" />
      <span className="min-w-0 flex-1 leading-tight">
        <span className="block text-sm font-semibold whitespace-nowrap">New record</span>
        <span className="block truncate text-xs">{LABEL[r.kind]}</span>
      </span>
      <span className="shrink-0 whitespace-nowrap tabular-nums">
        <span className="text-sm">
          {reps ? from : formatWeight(r.previous, unit, r.kind === 'e1rm' ? 1 : 2)} →{' '}
        </span>
        <span className="text-lg font-bold min-[26rem]:text-xl">{n >= to ? final : n.toFixed(places)}</span>
        <span className="text-sm"> {reps ? 'reps' : unit}</span>
      </span>
    </span>
  );
}
