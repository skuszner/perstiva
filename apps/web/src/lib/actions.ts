import { useNavigate } from 'react-router';
import { startWorkout, type Routine } from '@perstiva/core';
import { toast } from '../ui/toast';
import { useData } from './data';
import { save } from './db';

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
