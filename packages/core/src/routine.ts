import { catalogId, type STARTER_PLANS } from './catalog';
import { newId } from './ids';
import type { Routine, RoutineExercise, Workout } from './schemas';

/** Every way of making a routine from something else. The result always has its own ids and dates. */
const create = (
  name: string,
  description: string,
  exercises: Omit<RoutineExercise, 'id'>[],
  now: Date,
): Routine => ({
  id: newId(),
  name,
  description,
  days: [],
  exercises: exercises.map((e) => ({ ...e, id: newId() })),
  createdAt: now.toISOString(),
  updatedAt: now.toISOString(),
});

export const duplicateRoutine = (r: Routine, now = new Date()): Routine =>
  create(`${r.name.slice(0, 73)} (copy)`, r.description, r.exercises, now);

export const routinesFromPlan = (plan: (typeof STARTER_PLANS)[number], now = new Date()): Routine[] =>
  plan.routines.map((t, i) =>
    create(
      t.name,
      t.description,
      t.exercises.map(([slug, targetSets, repsMin, repsMax, restSec]) => ({
        exerciseId: catalogId(slug),
        targetSets,
        repsMin,
        repsMax,
        restSec,
      })),
      new Date(now.getTime() + i), // routines are listed by age, so this keeps them in order
    ),
  );

export const routineFromWorkout = (w: Workout, now = new Date()): Routine =>
  create(
    w.name,
    '',
    w.exercises.map((e) => {
      const working = e.sets.filter((s) => s.type !== 'warmup');
      // An exercise that was only warmed up still needs a rep range.
      const reps = (working.length ? working : e.sets).map((s) => Math.min(100, Math.max(1, s.reps ?? 1)));
      return {
        exerciseId: e.exerciseId,
        targetSets: Math.min(20, Math.max(1, working.length)),
        repsMin: e.repsMin ?? Math.min(...reps),
        repsMax: e.repsMax ?? Math.max(...reps),
        restSec: e.restSec,
      };
    }),
    now,
  );
