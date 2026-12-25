import { estimate1rm, isWorkingSet, setVolume } from './calc';
import type { Day } from './dates';
import type { Workout, WorkoutSet } from './schemas';

export type RecordKind = 'weight' | 'e1rm' | 'reps' | 'volume';

export interface PersonalRecord {
  id: string;
  kind: RecordKind;
  exerciseId: string;
  exerciseName: string;
  /** kg for weight, e1rm and volume; a count for reps. */
  value: number;
  /** The value this beat, or null for the first ever result on this exercise. */
  previous: number | null;
  weightKg: number | null;
  reps: number | null;
  workoutId: string;
  day: Day;
  at: string;
}

export interface Bests {
  weight: number;
  e1rm: number;
  volume: number;
  sessions: number;
  /** Best reps achieved at each exact weight. */
  repsAt: Map<number, number>;
}

const EPS = 1e-6;
const emptyBests = (): Bests => ({ weight: 0, e1rm: 0, volume: 0, sessions: 0, repsAt: new Map() });

export const byCompletion = (a: Workout, b: Workout): number =>
  (a.completedAt ?? '').localeCompare(b.completedAt ?? '') || a.id.localeCompare(b.id);

/**
 * A rep record needs the exact weight to have been lifted before, and must beat every earlier set
 * at that weight *or heavier*. Otherwise dropping to an easy new weight would count as progress.
 */
function repsToBeat(b: Bests, weight: number): number | null {
  if (!b.repsAt.has(weight)) return null;
  let max = 0;
  for (const [w, r] of b.repsAt) if (w >= weight) max = Math.max(max, r);
  return max;
}

/** A record one set breaks, with the number it beat. */
export type SetRecord = Pick<PersonalRecord, 'kind' | 'value' | 'weightKg'> & { previous: number };

/** The records a set would break, most impressive first. Powers the live badge while training. */
export function setRecords(b: Bests | undefined, s: WorkoutSet): SetRecord[] {
  if (!b || b.sessions === 0 || !isWorkingSet(s)) return [];
  const weight = s.weightKg ?? 0;
  const reps = s.reps!;
  const out: SetRecord[] = [];
  const push = (kind: RecordKind, value: number, previous: number) =>
    out.push({ kind, value, previous, weightKg: weight });
  if (weight > b.weight + EPS) push('weight', weight, b.weight);
  const target = repsToBeat(b, weight);
  if (target !== null && reps > target) push('reps', reps, target);
  const e1rm = estimate1rm(weight, reps) ?? 0;
  if (e1rm > b.e1rm + EPS && b.e1rm > 0) push('e1rm', e1rm, b.e1rm);
  return out;
}

function foldSets(b: Bests, sets: WorkoutSet[]): void {
  let volume = 0;
  for (const s of sets) {
    const weight = s.weightKg ?? 0;
    b.weight = Math.max(b.weight, weight);
    b.e1rm = Math.max(b.e1rm, estimate1rm(weight, s.reps!) ?? 0);
    b.repsAt.set(weight, Math.max(b.repsAt.get(weight) ?? 0, s.reps!));
    volume += setVolume(s);
  }
  b.volume = Math.max(b.volume, volume);
  b.sessions++;
}

/** Working sets per exercise; the same exercise added twice counts as one session. */
function groupByExercise(w: Workout) {
  const groups = new Map<string, { name: string; sets: WorkoutSet[] }>();
  for (const e of w.exercises) {
    const sets = e.sets.filter(isWorkingSet);
    if (!sets.length) continue;
    const g = groups.get(e.exerciseId);
    if (g) g.sets.push(...sets);
    else groups.set(e.exerciseId, { name: e.name, sets });
  }
  return groups;
}

/**
 * Replays history in order. Records are always derived, never stored, so correcting or deleting a
 * workout can't leave a stale record behind.
 */
export function analyseRecords(workouts: Workout[]): {
  records: PersonalRecord[];
  bests: Map<string, Bests>;
} {
  const bests = new Map<string, Bests>();
  const records: PersonalRecord[] = [];

  for (const w of workouts.filter((x) => x.status === 'completed').sort(byCompletion)) {
    for (const [exerciseId, { name, sets }] of groupByExercise(w)) {
      const b = bests.get(exerciseId) ?? emptyBests();
      bests.set(exerciseId, b);
      const first = b.sessions === 0;
      const push = (kind: RecordKind, value: number, previous: number | null, s: WorkoutSet | null) =>
        records.push({
          id: `${w.id}:${exerciseId}:${kind}:${s?.weightKg ?? ''}`,
          kind,
          value,
          previous: first ? null : previous,
          exerciseId,
          exerciseName: name,
          weightKg: s ? (s.weightKg ?? 0) : null,
          reps: s?.reps ?? null,
          workoutId: w.id,
          day: w.localDate,
          at: w.completedAt!,
        });

      const heaviest = sets.reduce((a, s) =>
        (s.weightKg ?? 0) > (a.weightKg ?? 0) ||
        ((s.weightKg ?? 0) === (a.weightKg ?? 0) && s.reps! > a.reps!)
          ? s
          : a,
      );
      if ((heaviest.weightKg ?? 0) > b.weight + EPS) push('weight', heaviest.weightKg!, b.weight, heaviest);

      const e1 = (s: WorkoutSet) => estimate1rm(s.weightKg ?? 0, s.reps!) ?? 0;
      const strongest = sets.reduce((a, s) => (e1(s) > e1(a) ? s : a));
      if (e1(strongest) > b.e1rm + EPS && (first || b.e1rm > 0))
        push('e1rm', e1(strongest), b.e1rm, strongest);

      const topAt = new Map<number, WorkoutSet>();
      for (const s of sets) {
        const k = s.weightKg ?? 0;
        if (s.reps! > (topAt.get(k)?.reps ?? 0)) topAt.set(k, s);
      }
      for (const [weight, s] of topAt) {
        const target = repsToBeat(b, weight);
        if (target !== null && s.reps! > target) push('reps', s.reps!, target, s);
        else if (first && weight === 0 && topAt.size === 1) push('reps', s.reps!, null, s);
      }

      const volume = sets.reduce((t, s) => t + setVolume(s), 0);
      if (volume > b.volume + EPS && (first || b.volume > 0)) push('volume', volume, b.volume, null);

      foldSets(b, sets);
    }
  }
  return { records, bests };
}

/** Records that beat an earlier result. First-time baselines are kept in history but aren't achievements. */
export const isImprovement = (r: PersonalRecord): boolean => r.previous !== null;
