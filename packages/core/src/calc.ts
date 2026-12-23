import type { Workout, WorkoutExercise, WorkoutSet } from './schemas';

/** The only sets that count towards volume, records and progression: ticked off, and not a warm-up. */
export const isWorkingSet = (s: WorkoutSet): boolean =>
  s.done && s.type !== 'warmup' && s.reps !== null && s.reps > 0;

export const setVolume = (s: WorkoutSet): number => (isWorkingSet(s) ? (s.weightKg ?? 0) * (s.reps ?? 0) : 0);
export const exerciseVolume = (e: WorkoutExercise): number => e.sets.reduce((t, s) => t + setVolume(s), 0);
export const workoutVolume = (w: Workout): number => w.exercises.reduce((t, e) => t + exerciseVolume(e), 0);
export const workingSets = (w: Workout): number =>
  w.exercises.reduce((t, e) => t + e.sets.filter(isWorkingSet).length, 0);

/** Rep-max formulas drift badly on long sets, so sets above this many reps give no estimate. */
export const E1RM_MAX_REPS = 12;

/** Epley estimate; a single is its own one-rep max. Null when no sensible estimate exists. */
export function estimate1rm(weightKg: number, reps: number): number | null {
  if (weightKg <= 0 || reps < 1 || reps > E1RM_MAX_REPS) return null;
  return reps === 1 ? weightKg : weightKg * (1 + reps / 30);
}

export function elapsedMs(w: Workout, now: number = Date.now()): number {
  const end = w.completedAt ?? w.pausedAt;
  return Math.max(0, (end ? Date.parse(end) : now) - Date.parse(w.startedAt) - w.pausedMs);
}
