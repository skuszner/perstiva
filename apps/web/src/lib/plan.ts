import { useMemo } from 'react';
import { cycleAt, cycleSlots, plannedOn, weekdayOf, type Cycle, type Routine } from '@perstiva/core';
import { useData } from './data';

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
