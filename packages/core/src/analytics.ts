import { estimate1rm, exerciseVolume, isWorkingSet, setVolume, workingSets, workoutVolume } from './calc';
import { monthOf, monthsInRange, weekOf, weeksInRange, type Day } from './dates';
import { byCompletion } from './records';
import { MUSCLES, type Exercise, type Muscle, type RoutineExercise, type Workout } from './schemas';

export interface Totals {
  workouts: number;
  volumeKg: number;
  sets: number;
  durationSec: number;
}

export const totals = (ws: Workout[]): Totals =>
  ws.reduce(
    (t, w) => ({
      workouts: t.workouts + 1,
      volumeKg: t.volumeKg + workoutVolume(w),
      sets: t.sets + workingSets(w),
      durationSec: t.durationSec + (w.durationSec ?? 0),
    }),
    { workouts: 0, volumeKg: 0, sets: 0, durationSec: 0 },
  );

export const inRange = (ws: Workout[], from: Day, to: Day): Workout[] =>
  ws.filter((w) => w.localDate >= from && w.localDate <= to);

export interface Bucket {
  key: string;
  workouts: number;
  volumeKg: number;
  sets: number;
}

/** Totals per week or month. Empty periods are included, so gaps in training stay visible. */
export function bucketed(ws: Workout[], by: 'week' | 'month', from: Day, to: Day): Bucket[] {
  const keyOf = by === 'week' ? weekOf : monthOf;
  const keys = by === 'week' ? weeksInRange(from, to) : monthsInRange(from, to);
  const map = new Map<string, Bucket>(keys.map((key) => [key, { key, workouts: 0, volumeKg: 0, sets: 0 }]));
  for (const w of ws) {
    const b = map.get(keyOf(w.localDate));
    if (!b) continue;
    b.workouts++;
    b.volumeKg += workoutVolume(w);
    b.sets += workingSets(w);
  }
  return [...map.values()];
}

/** Credits each exercise's primary muscle only, so the totals add up to what was lifted. */
export function byMuscle(ws: Workout[]): { muscle: Muscle; volumeKg: number; sets: number }[] {
  const map = new Map(MUSCLES.map((muscle) => [muscle, { muscle, volumeKg: 0, sets: 0 }]));
  for (const w of ws)
    for (const e of w.exercises) {
      const m = map.get(e.muscle)!;
      m.volumeKg += exerciseVolume(e);
      m.sets += e.sets.filter(isWorkingSet).length;
    }
  return [...map.values()].filter((m) => m.sets > 0).sort((a, b) => b.sets - a.sets);
}

export interface MuscleSummary {
  /** Working sets that trained it directly, and the weight they moved. */
  sets: number;
  volumeKg: number;
  /** Working sets of other lifts that it assisted in. */
  helped: number;
  lastDay: Day | null;
  /** Exercises that train it directly, most sets first. */
  lifts: { id: string; name: string; sets: number }[];
}

export function muscleSummary(ws: Workout[], muscle: Muscle): MuscleSummary {
  const out: MuscleSummary = { sets: 0, volumeKg: 0, helped: 0, lastDay: null, lifts: [] };
  const lifts = new Map<string, MuscleSummary['lifts'][number]>();
  for (const w of [...ws].sort(byCompletion))
    for (const e of w.exercises) {
      const sets = e.sets.filter(isWorkingSet).length;
      if (!sets) continue;
      if (e.muscle === muscle) {
        out.sets += sets;
        out.volumeKg += exerciseVolume(e);
        if (!out.lastDay || w.localDate > out.lastDay) out.lastDay = w.localDate;
        const total = (lifts.get(e.exerciseId)?.sets ?? 0) + sets;
        lifts.set(e.exerciseId, { id: e.exerciseId, name: e.name, sets: total });
      } else if (e.secondary.includes(muscle)) out.helped += sets;
    }
  out.lifts = [...lifts.values()].sort((a, b) => b.sets - a.sets || a.name.localeCompare(b.name));
  return out;
}

export interface ExercisePoint {
  workoutId: string;
  day: Day;
  at: string;
  topWeightKg: number;
  e1rmKg: number | null;
  volumeKg: number;
  topReps: number;
  sets: number;
}

export function exerciseHistory(ws: Workout[], exerciseId: string): ExercisePoint[] {
  return [...ws].sort(byCompletion).flatMap((w) => {
    const sets = w.exercises
      .filter((e) => e.exerciseId === exerciseId)
      .flatMap((e) => e.sets)
      .filter(isWorkingSet);
    if (!sets.length) return [];
    const e1 = sets.map((s) => estimate1rm(s.weightKg ?? 0, s.reps!)).filter((x) => x !== null);
    return [
      {
        workoutId: w.id,
        day: w.localDate,
        at: w.completedAt!,
        topWeightKg: Math.max(...sets.map((s) => s.weightKg ?? 0)),
        e1rmKg: e1.length ? Math.max(...e1) : null,
        volumeKg: sets.reduce((t, s) => t + setVolume(s), 0),
        topReps: Math.max(...sets.map((s) => s.reps!)),
        sets: sets.length,
      },
    ];
  });
}

/** Exercises that appear in the given workouts, most-trained first. */
export function trainedExercises(ws: Workout[]): { id: string; name: string; sessions: number }[] {
  const map = new Map<string, { id: string; name: string; sessions: number }>();
  for (const w of [...ws].sort(byCompletion))
    for (const id of new Set(w.exercises.map((e) => e.exerciseId))) {
      const name = w.exercises.find((e) => e.exerciseId === id)!.name;
      map.set(id, { id, name, sessions: (map.get(id)?.sessions ?? 0) + 1 });
    }
  return [...map.values()].sort((a, b) => b.sessions - a.sessions || a.name.localeCompare(b.name));
}

export interface MusclesWorked {
  /** Trained directly, most working sets first. */
  main: { muscle: Muscle; sets: number }[];
  /** Only assisted in other lifts. */
  secondary: Muscle[];
}

function tally(items: { muscle: Muscle; secondary: readonly Muscle[]; sets: number }[]): MusclesWorked {
  const done = items.filter((e) => e.sets > 0);
  const main = MUSCLES.map((muscle) => ({
    muscle,
    sets: done.reduce((t, e) => t + (e.muscle === muscle ? e.sets : 0), 0),
  }))
    .filter((m) => m.sets > 0)
    .sort((a, b) => b.sets - a.sets);
  const direct = new Set(main.map((m) => m.muscle));
  const helped = new Set(done.flatMap((e) => e.secondary));
  return { main, secondary: MUSCLES.filter((m) => helped.has(m) && !direct.has(m)) };
}

export const musclesWorked = (ws: Workout[]): MusclesWorked =>
  tally(ws.flatMap((w) => w.exercises).map((e) => ({ ...e, sets: e.sets.filter(isWorkingSet).length })));

/** What a routine will train. Exercises that have since been deleted are left out. */
export const musclesPlanned = (
  exercises: readonly RoutineExercise[],
  byId: ReadonlyMap<string, Exercise>,
): MusclesWorked =>
  tally(
    exercises.flatMap(({ exerciseId, targetSets }) => {
      const e = byId.get(exerciseId);
      return e ? [{ muscle: e.muscle, secondary: e.secondary, sets: targetSets }] : [];
    }),
  );
