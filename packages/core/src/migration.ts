import { z } from 'zod';
import { newId } from './ids';
import {
  exerciseSchema,
  routineSchema,
  settingsSchema,
  workoutSchema,
  type Exercise,
  type Routine,
  type Settings,
  type Workout,
} from './schemas';

export interface Snapshot {
  exercises: Exercise[];
  routines: Routine[];
  workouts: Workout[];
  settings: Settings | null;
}

export const backupSchema = z.object({
  app: z.literal('perstiva'),
  version: z.literal(1),
  exportedAt: z.iso.datetime(),
  exercises: z.array(exerciseSchema),
  routines: z.array(routineSchema),
  workouts: z.array(workoutSchema),
  settings: settingsSchema.nullable(),
});
export type Backup = z.infer<typeof backupSchema>;

export interface MergePlan {
  exercises: Exercise[];
  routines: Routine[];
  workouts: Workout[];
  /** Null when the destination's own settings should stand. */
  settings: Settings | null;
  skipped: number;
}

const norm = (s: string) => s.trim().toLowerCase().replace(/\s+/g, ' ');
const routineShape = (r: Routine, resolve: (id: string) => string) =>
  JSON.stringify([
    norm(r.name),
    r.exercises.map((e) => [resolve(e.exerciseId), e.targetSets, e.repsMin, e.repsMax, e.restSec]),
  ]);

/**
 * Plans how to fold one data set into another (guest → account, or a backup file → this device).
 * Only ever adds: nothing already in the destination is changed or removed, and merging the same
 * source twice adds nothing the second time.
 */
export function planMerge(source: Snapshot, dest: Snapshot, suffix = 'guest'): MergePlan {
  let skipped = 0;
  const remap = new Map<string, string>();
  const resolve = (id: string) => remap.get(id) ?? id;

  const exIds = new Set(dest.exercises.map((e) => e.id));
  const exByName = new Map(dest.exercises.map((e) => [`${norm(e.name)}|${e.equipment}`, e.id]));
  const exercises = source.exercises.filter((e) => {
    const twin = exByName.get(`${norm(e.name)}|${e.equipment}`);
    if (!exIds.has(e.id) && !twin) return true;
    if (!exIds.has(e.id) && twin) remap.set(e.id, twin);
    skipped++;
    return false;
  });

  const routineIds = new Set(dest.routines.map((r) => r.id));
  const shapes = new Map(dest.routines.map((r) => [routineShape(r, (x) => x), r.id]));
  const routineRemap = new Map<string, string>();
  const routineId = (id: string | null) => (id === null ? null : (routineRemap.get(id) ?? id));
  const names = new Set(dest.routines.map((r) => norm(r.name)));
  const routines = source.routines.flatMap((r) => {
    const twin = shapes.get(routineShape(r, resolve));
    if (routineIds.has(r.id) || twin) {
      if (!routineIds.has(r.id) && twin) routineRemap.set(r.id, twin);
      skipped++;
      return [];
    }
    const name = names.has(norm(r.name)) ? `${r.name.slice(0, 70)} (${suffix})` : r.name;
    return [{ ...r, name, exercises: r.exercises.map((e) => ({ ...e, exerciseId: resolve(e.exerciseId) })) }];
  });

  const workoutIds = new Set(dest.workouts.map((w) => w.id));
  const moments = new Set(dest.workouts.map((w) => `${w.startedAt}|${norm(w.name)}`));
  const workouts = source.workouts.flatMap((w) => {
    if (workoutIds.has(w.id) || moments.has(`${w.startedAt}|${norm(w.name)}`)) {
      skipped++;
      return [];
    }
    return [
      {
        ...w,
        routineId: routineId(w.routineId),
        exercises: w.exercises.map((e) => ({ ...e, exerciseId: resolve(e.exerciseId) })),
      },
    ];
  });

  const destUntouched = !dest.workouts.length && !dest.settings?.weeklyTargets.length;
  return {
    exercises,
    routines,
    workouts,
    settings:
      destUntouched && source.settings
        ? { ...source.settings, cycle: source.settings.cycle.map(routineId) }
        : null,
    skipped,
  };
}

export function duplicateRoutine(r: Routine, now = new Date()): Routine {
  const at = now.toISOString();
  return {
    ...r,
    id: newId(),
    name: `${r.name.slice(0, 73)} (copy)`,
    days: [],
    exercises: r.exercises.map((e) => ({ ...e, id: newId() })),
    createdAt: at,
    updatedAt: at,
  };
}
