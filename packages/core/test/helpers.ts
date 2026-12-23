import {
  addDays,
  catalogById,
  catalogId,
  defaultSettings,
  newSet,
  toWorkoutExercise,
  newId,
  type Settings,
  type Workout,
  type WorkoutSet,
} from '../src';

type S = [weight: number | null, reps: number, over?: Partial<WorkoutSet>];
export function workout(day: string, lifts: Record<string, S[]>, over: Partial<Workout> = {}): Workout {
  const at = `${day}T10:00:00.000Z`;
  return {
    id: newId(),
    routineId: null,
    name: 'Session',
    status: 'completed',
    startedAt: at,
    completedAt: `${day}T11:00:00.000Z`,
    localDate: day,
    pausedAt: null,
    pausedMs: 0,
    durationSec: 3600,
    notes: '',
    updatedAt: at,
    exercises: Object.entries(lifts).map(([slug, sets]) => ({
      ...toWorkoutExercise(catalogById.get(catalogId(slug))!),
      sets: sets.map(([weightKg, reps, o]) => newSet({ weightKg, reps, done: true, doneAt: at, ...o })),
    })),
    ...over,
  };
}
export const settings = (target: number | null, from = '2026-01-05', restWeeks: string[] = []): Settings => ({
  ...defaultSettings(),
  weeklyTargets: target ? [{ from, target }] : [],
  restWeeks,
});
/** n training days in the week starting on `monday`. */
export const week = (monday: string, n: number) =>
  Array.from({ length: n }, (_, i) => workout(addDays(monday, i), { 'bench-press': [[60, 5]] }));
