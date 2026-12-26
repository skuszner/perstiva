import { useNavigate } from 'react-router';
import { routinesFromPlan, startWorkout, type Routine, type STARTER_PLANS } from '@perstiva/core';
import { toast } from '../ui/toast';
import { useData } from './data';
import { save, type PerstivaDb } from './db';

let starting = false;

/** Starts a workout, or returns to the one already running: there's only ever one at a time. */
export function useStartWorkout(): (routine?: Routine) => Promise<void> {
  const { db, exerciseById } = useData();
  const navigate = useNavigate();
  return async (routine) => {
    if (starting) return;
    starting = true;
    try {
      if (await db.workouts.where('status').equals('active').count())
        toast('You already have a workout in progress');
      else {
        await save(db, 'workout', startWorkout({ routine, exercises: exerciseById }));
        // Asks the browser not to evict our storage when space runs low.
        void navigator.storage?.persist?.().catch(() => {});
      }
      await navigate('/workout');
    } finally {
      starting = false;
    }
  };
}

export async function addPlan(db: PerstivaDb, plan: (typeof STARTER_PLANS)[number]): Promise<void> {
  for (const r of routinesFromPlan(plan)) await save(db, 'routine', r);
  toast(`${plan.name} added to your routines`);
}
