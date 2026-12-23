import { useEffect, useState } from 'react';
import { elapsedMs, type Workout } from '@perstiva/core';
import { fmtClock } from '../lib/format';

export function useNow(everyMs = 1000, active = true): number {
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    if (!active) return;
    // The clock is the outside system here: without this, resuming shows the old time for up to a tick.
    // oxlint-disable-next-line react/set-state-in-effect
    setNow(Date.now());
    const t = setInterval(() => setNow(Date.now()), everyMs);
    return () => clearInterval(t);
  }, [everyMs, active]);
  return now;
}
export function ElapsedTime({ workout }: { workout: Workout }) {
  const now = useNow(1000, !workout.pausedAt);
  return <span className="tabular-nums">{fmtClock(elapsedMs(workout, now))}</span>;
}
