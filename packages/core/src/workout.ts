import { elapsedMs } from './calc';
import { addDays, localDay, type Day } from './dates';
import { newId } from './ids';
import { byCompletion } from './records';
import { dayFitsStart } from './schemas';
import type { Exercise, Routine, Tracking, Workout, WorkoutExercise, WorkoutSet } from './schemas';

/** Every function here returns a new workout and never touches its input. */

const iso = (now: Date) => now.toISOString();

export const newSet = (over: Partial<WorkoutSet> = {}): WorkoutSet => ({
  id: newId(),
  type: 'normal',
  weightKg: null,
  reps: null,
  done: false,
  doneAt: null,
  ...over,
});

export function toWorkoutExercise(
  e: Exercise,
  plan: { sets?: number; repsMin?: number | null; repsMax?: number | null; restSec?: number | null } = {},
): WorkoutExercise {
  return {
    id: newId(),
    exerciseId: e.id,
    name: e.name,
    muscle: e.muscle,
    secondary: [...e.secondary],
    equipment: e.equipment,
    tracking: e.tracking,
    notes: '',
    restSec: plan.restSec ?? null,
    repsMin: plan.repsMin ?? null,
    repsMax: plan.repsMax ?? null,
    sets: Array.from({ length: plan.sets ?? 1 }, () => newSet()),
  };
}

/** An exercise to log, with as many sets as last time. */
export const exerciseLike = (e: Exercise, last: Performance | undefined): WorkoutExercise =>
  toWorkoutExercise(e, { sets: Math.max(1, last?.sets.filter((s) => s.type !== 'warmup').length ?? 3) });

export function startWorkout(
  opts: { routine?: Routine; exercises?: Map<string, Exercise>; name?: string; now?: Date } = {},
): Workout {
  const now = opts.now ?? new Date();
  const exercises = (opts.routine?.exercises ?? []).flatMap((r) => {
    const e = opts.exercises?.get(r.exerciseId);
    return e
      ? [
          toWorkoutExercise(e, {
            sets: r.targetSets,
            repsMin: r.repsMin,
            repsMax: r.repsMax,
            restSec: r.restSec,
          }),
        ]
      : [];
  });
  return {
    id: newId(),
    routineId: opts.routine?.id ?? null,
    name: opts.routine?.name ?? opts.name ?? 'Workout',
    status: 'active',
    startedAt: iso(now),
    completedAt: null,
    localDate: localDay(now),
    pausedAt: null,
    pausedMs: 0,
    durationSec: null,
    notes: '',
    exercises,
    updatedAt: iso(now),
  };
}

export const mapExercise = (
  w: Workout,
  id: string,
  fn: (e: WorkoutExercise) => WorkoutExercise,
): Workout => ({
  ...w,
  exercises: w.exercises.map((e) => (e.id === id ? fn(e) : e)),
});
export const mapSet = (w: Workout, exId: string, setId: string, fn: (s: WorkoutSet) => WorkoutSet): Workout =>
  mapExercise(w, exId, (e) => ({ ...e, sets: e.sets.map((s) => (s.id === setId ? fn(s) : s)) }));

export function moveItem<T>(list: T[], from: number, to: number): T[] {
  if (from === to || from < 0 || to < 0 || from >= list.length || to >= list.length) return list;
  const next = [...list];
  next.splice(to, 0, ...next.splice(from, 1));
  return next;
}

export const pause = (w: Workout, now = new Date()): Workout =>
  w.pausedAt ? w : { ...w, pausedAt: iso(now) };
export const resume = (w: Workout, now = new Date()): Workout =>
  w.pausedAt
    ? { ...w, pausedAt: null, pausedMs: w.pausedMs + Math.max(0, now.getTime() - Date.parse(w.pausedAt)) }
    : w;

/** Leaves out sets that were never ticked off, and exercises left with none. */
export const onlyDone = (w: Workout): Workout => ({
  ...w,
  exercises: w.exercises
    .map((e) => ({ ...e, sets: e.sets.filter((s) => s.done) }))
    .filter((e) => e.sets.length > 0),
});

/** Completes a workout, keeping only what was actually ticked off. Finishing twice is a no-op. */
export function finish(w: Workout, now = new Date()): Workout {
  if (w.status === 'completed') return w;
  const running = resume(w, now);
  const end = new Date(Math.max(now.getTime(), Date.parse(w.startedAt)));
  return {
    ...onlyDone(running),
    status: 'completed',
    completedAt: iso(end),
    durationSec: Math.round(elapsedMs(running, end.getTime()) / 1000),
  };
}

/** Completes a workout that was done earlier, at a local day and `HH:MM` time. Null if the times aren't valid. */
export function finishPast(
  w: Workout,
  at: { day: Day; time: string; minutes: number },
  now = new Date(),
): Workout | null {
  const start = new Date(`${at.day}T${at.time}`);
  if (Number.isNaN(start.getTime())) return null;
  // Rewards tell workouts apart by finish time, so two logged for the same minute mustn't share one.
  start.setSeconds(now.getSeconds(), now.getMilliseconds());
  const end = new Date(start.getTime() + at.minutes * 60_000);
  const done = finish({ ...w, startedAt: iso(start), localDate: at.day }, end);
  return {
    ...done,
    exercises: done.exercises.map((e) => ({ ...e, sets: e.sets.map((s) => ({ ...s, doneAt: iso(end) })) })),
  };
}

/**
 * The days a workout can count towards: the one it started on and those either side, for sessions
 * around midnight. Never a day still to come.
 */
export function daysFor(w: Workout, today: Day = localDay()): Day[] {
  const started = localDay(new Date(w.startedAt));
  const near = [-1, 0, 1]
    .map((n) => addDays(started, n))
    .filter((d) => d <= today && dayFitsStart(d, w.startedAt));
  return [...new Set([...near, w.localDate])].sort();
}

export const pendingSets = (w: Workout): number =>
  w.exercises.reduce((n, e) => n + e.sets.filter((s) => !s.done).length, 0);

export interface Performance {
  workoutId: string;
  localDate: string;
  sets: WorkoutSet[];
}

/** Most recent completed session for each exercise. */
export function latestPerformances(workouts: Workout[]): Map<string, Performance> {
  const out = new Map<string, Performance>();
  for (const w of [...workouts].sort(byCompletion))
    for (const e of w.exercises) {
      const sets = e.sets.filter((s) => s.done);
      if (sets.length) out.set(e.exerciseId, { workoutId: w.id, localDate: w.localDate, sets });
    }
  return out;
}

export interface Suggestion {
  weightKg: number | null;
  reps: number | null;
}

/** The matching set from last time: warm-ups line up with warm-ups, working sets with working sets. */
export function previousSet(
  sets: WorkoutSet[],
  index: number,
  prev: Performance | undefined,
): WorkoutSet | undefined {
  const warm = sets[index]!.type === 'warmup';
  const nth = sets.slice(0, index).filter((s) => (s.type === 'warmup') === warm).length;
  return prev?.sets.filter((s) => (s.type === 'warmup') === warm)[nth];
}

/** What to prefill: last session's matching set, else the set just above, else the routine's rep target. */
export function suggestSet(e: WorkoutExercise, index: number, prev: Performance | undefined): Suggestion {
  const last = previousSet(e.sets, index, prev);
  const above = e.sets
    .slice(0, index)
    .reverse()
    .find((s) => s.weightKg !== null || s.reps !== null);
  return {
    weightKg: last?.weightKg ?? above?.weightKg ?? null,
    reps: last?.reps ?? above?.reps ?? e.repsMin ?? null,
  };
}

/** Ticks a set, filling blanks from the suggestion. Returns null when there still isn't enough to log. */
export function completeSet(
  s: WorkoutSet,
  hint: Suggestion,
  tracking: Tracking,
  now = new Date(),
): WorkoutSet | null {
  const weightKg = s.weightKg ?? hint.weightKg ?? (tracking === 'bodyweight' ? 0 : null);
  const reps = s.reps ?? hint.reps;
  if (weightKg === null || !reps) return null;
  return { ...s, weightKg, reps, done: true, doneAt: iso(now) };
}
