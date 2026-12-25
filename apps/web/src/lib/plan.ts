import { useMemo } from 'react';
import {
  cycleAt,
  cycleSlots,
  daysBetween,
  plannedOn,
  weekdayOf,
  type Cycle,
  type Routine,
} from '@perstiva/core';
import { useData } from './data';
import { fmtDay } from './format';

export interface Plan {
  /** Set while following a repeating cycle, which takes the place of planned weekdays. */
  cycle: Cycle | null;
  /** What's planned for today or a later day. */
  on: (day: string) => Routine[] | 'rest';
}

export function usePlan(): Plan {
  const { settings, routines, history, today } = useData();
  return useMemo(() => {
    const cycle = cycleAt(cycleSlots(settings, routines), history, today);
    return {
      cycle,
      on: (day) => {
        if (day < today) return [];
        if (!cycle) return routines.filter((r) => r.days.includes(weekdayOf(day)));
        const slot = plannedOn(cycle, day);
        return slot === null ? 'rest' : slot ? [slot] : [];
      },
    };
  }, [settings, routines, history, today]);
}

/** Whether today has a planned workout that hasn't been done yet. */
export function useWorkoutDue(): boolean {
  const { history, today } = useData();
  const { cycle, on } = usePlan();
  if (cycle) return cycle.next.day <= today;
  const planned = on(today);
  return (
    planned !== 'rest' &&
    planned.some((r) => !history.some((w) => w.localDate === today && w.routineId === r.id))
  );
}

export interface UpNext {
  next: Routine;
  /** Why it's next, or when. */
  status: string;
  /** Every other routine, the one that has waited longest first. */
  others: Routine[];
}

/** The routine to offer first. Null until there's at least one. */
export function useUpNext(): UpNext | null {
  const { routines, history, today } = useData();
  const { cycle, on } = usePlan();
  if (!routines.length) return null;
  const doneToday = new Set(history.filter((w) => w.localDate === today).map((w) => w.routineId));
  const lastUsed = new Map<string, string>();
  for (const w of history)
    if (w.routineId && !lastUsed.has(w.routineId)) lastUsed.set(w.routineId, w.localDate);
  const todays = on(today);
  const planned = todays === 'rest' ? [] : todays.filter((r) => !doneToday.has(r.id));
  // Without a plan for today, offer whatever has waited longest.
  const byAge = [...routines].sort((a, b) =>
    (lastUsed.get(a.id) ?? '').localeCompare(lastUsed.get(b.id) ?? ''),
  );
  const next = cycle?.next.routine ?? planned[0] ?? byAge.find((r) => !doneToday.has(r.id)) ?? byAge[0]!;
  const last = lastUsed.get(next.id);
  const wait = cycle ? daysBetween(today, cycle.next.day) : 0;
  let status = 'Ready when you are';
  if (cycle)
    status = !wait
      ? 'Next in your cycle'
      : `${cycle.from > today ? 'Done for today' : 'Rest day'}. Next is ${wait === 1 ? 'tomorrow' : fmtDay(cycle.next.day)}`;
  else if (planned.length) status = 'Planned for today';
  else if (last)
    status = `Last done ${fmtDay(last, today).replace(/^(Today|Yesterday)$/, (d) => d.toLowerCase())}`;
  return { next, status, others: byAge.filter((r) => r.id !== next.id) };
}
