import {
  addDays,
  catalogById,
  catalogId,
  defaultSettings,
  localDay,
  newId,
  newSet,
  toWorkoutExercise,
  weekOf,
  type Backup,
  type Routine,
  type Workout,
} from '../packages/core/src';

const PLAN: Record<string, [slug: string, start: number, gain: number, reps: number, sets: number][]> = {
  'Push Day': [
    ['bench-press', 70, 1.1, 6, 3],
    ['incline-dumbbell-press', 24, 0.35, 10, 3],
    ['overhead-press', 42.5, 0.5, 7, 3],
    ['lateral-raise', 9, 0.12, 14, 3],
    ['triceps-pushdown', 25, 0.4, 12, 3],
  ],
  'Pull Day': [
    ['barbell-row', 62.5, 0.9, 8, 3],
    ['lat-pulldown', 55, 0.7, 10, 3],
    ['pull-up', 0, 0, 7, 3],
    ['face-pull', 20, 0.3, 14, 3],
    ['dumbbell-curl', 12, 0.18, 11, 3],
  ],
  'Leg Day': [
    ['back-squat', 90, 1.6, 6, 3],
    ['romanian-deadlift', 80, 1.2, 9, 3],
    ['leg-press', 140, 2.5, 11, 3],
    ['standing-calf-raise', 60, 0.8, 13, 3],
  ],
};

/** Half a year of believable training: gradual progress, varied reps, and one quiet fortnight. */
export function sampleBackup(weeks = 26): Backup {
  let seed = 7;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const now = new Date().toISOString();
  const routines: Routine[] = Object.entries(PLAN).map(([name, ex], i) => ({
    id: newId(),
    name,
    description: '',
    days: [[0], [2], [4]][i]!,
    createdAt: `2026-01-0${i + 1}T00:00:00.000Z`,
    updatedAt: now,
    exercises: ex.map(([slug, , , reps, sets]) => ({
      id: newId(),
      exerciseId: catalogId(slug),
      targetSets: sets,
      repsMin: Math.max(1, reps - 2),
      repsMax: reps + 2,
      restSec: null,
    })),
  }));
  const monday = weekOf(localDay());
  const workouts: Workout[] = [];
  for (let w = weeks; w >= 0; w--) {
    if (w === 14 || w === 13) continue;
    routines.forEach((r, i) => {
      const day = addDays(monday, -7 * w + i * 2);
      if (day >= localDay() || rnd() < 0.08) return;
      const n = weeks - w;
      const at = `${day}T17:${10 + Math.floor(rnd() * 40)}:00.000Z`;
      const dur = 3000 + Math.floor(rnd() * 1500);
      workouts.push({
        id: newId(),
        routineId: r.id,
        name: r.name,
        status: 'completed',
        startedAt: at,
        completedAt: new Date(Date.parse(at) + dur * 1000).toISOString(),
        localDate: day,
        pausedAt: null,
        pausedMs: 0,
        durationSec: dur,
        notes: '',
        updatedAt: at,
        exercises: PLAN[r.name]!.map(([slug, start, gain, reps, sets]) => {
          const kg = Math.round((start + gain * n) / 2.5) * 2.5 || (start ? 2.5 : 0);
          return {
            ...toWorkoutExercise(catalogById.get(catalogId(slug))!, {
              repsMin: Math.max(1, reps - 2),
              repsMax: reps + 2,
            }),
            sets: [
              ...(start > 60
                ? [
                    newSet({
                      type: 'warmup',
                      weightKg: Math.round(kg / 5) * 2.5,
                      reps: 8,
                      done: true,
                      doneAt: at,
                    }),
                  ]
                : []),
              ...Array.from({ length: sets }, (_, s) =>
                newSet({
                  weightKg: kg,
                  reps: Math.max(
                    1,
                    reps + Math.round(rnd() * 2) - s + (slug === 'pull-up' ? Math.floor(n / 6) : 0),
                  ),
                  done: true,
                  doneAt: at,
                }),
              ),
            ],
          };
        }),
      });
    });
  }
  return {
    app: 'perstiva',
    version: 1,
    exportedAt: now,
    exercises: [],
    routines,
    workouts,
    settings: {
      ...defaultSettings(),
      weeklyTargets: [{ from: addDays(monday, -7 * weeks), target: 3 }],
      cycle: [...routines.map((r) => r.id), null],
      updatedAt: now,
    },
  };
}
