import { useNavigate } from 'react-router';
import { ROUTINE_TEMPLATES, catalogId, newId, startWorkout, type Routine } from '@perstiva/core';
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

export function routineFromTemplate(t: (typeof ROUTINE_TEMPLATES)[number]): Routine {
  const at = new Date().toISOString();
  return {
    id: newId(),
    name: t.name,
    description: t.description,
    days: [],
    createdAt: at,
    updatedAt: at,
    exercises: t.exercises.map(([slug, targetSets, repsMin, repsMax, restSec]) => ({
      id: newId(),
      exerciseId: catalogId(slug),
      targetSets,
      repsMin,
      repsMax,
      restSec,
    })),
  };
}
