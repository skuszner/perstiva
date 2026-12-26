import { describe, expect, it } from 'vitest';
import * as C from '../src';
import { workout } from './helpers';

describe('dates', () => {
  it('starts weeks on Monday, across year ends', () => {
    expect(C.weekOf('2026-12-24')).toBe('2026-12-21');
    expect(C.weekOf('2026-12-27')).toBe('2026-12-21');
    expect(C.weekOf('2027-01-01')).toBe('2026-12-28');
  });
  it('lists every month between two dates', () => {
    expect(C.monthsInRange('2025-11-20', '2026-02-01')).toEqual(['2025-11', '2025-12', '2026-01', '2026-02']);
  });
});

describe('units', () => {
  it('round-trips every pound entry in quarter steps', () => {
    for (let lb = 0; lb <= 1500; lb += 0.25) expect(C.fromKg(C.toKg(lb, 'lb'), 'lb')).toBe(lb);
  });
});

describe('volume', () => {
  const w = workout('2026-01-05', {
    'bench-press': [
      [40, 10, { type: 'warmup' }],
      [100, 5],
      [100, 5, { done: false }],
      [80, 8, { type: 'drop' }],
    ],
  });
  it('ignores warm-ups and unticked sets, counts drop sets', () => {
    expect(C.workoutVolume(w)).toBe(100 * 5 + 80 * 8);
    expect(C.workingSets(w)).toBe(2);
  });
});

describe('estimated 1RM', () => {
  it('uses Epley, treats a single as itself, and declines long sets', () => {
    expect(C.estimate1rm(100, 1)).toBe(100);
    expect(C.estimate1rm(100, 6)).toBeCloseTo(120);
    expect(C.estimate1rm(100, 13)).toBeNull();
    expect(C.estimate1rm(0, 10)).toBeNull();
  });
});

describe('catalogue', () => {
  it('has unique ids, covers every muscle group and passes validation', () => {
    expect(new Set(C.CATALOG.map((e) => e.id)).size).toBe(C.CATALOG.length);
    expect(new Set(C.CATALOG.map((e) => e.muscle))).toEqual(new Set(C.MUSCLES));
    for (const e of C.CATALOG) expect(C.exerciseSchema.safeParse(e).success, e.name).toBe(true);
  });
  it('keeps ids stable between releases', () => {
    expect(C.catalogId('bench-press')).toMatchInlineSnapshot(`"53706d80-195d-8bd6-9f85-2010129bcddf"`);
  });
  it('only references real exercises in templates', () => {
    for (const p of C.STARTER_PLANS) {
      for (const [slug] of p.routines.flatMap((r) => r.exercises))
        expect(C.catalogById.has(C.catalogId(slug)), slug).toBe(true);
      for (const r of C.routinesFromPlan(p)) expect(C.routineSchema.safeParse(r).success, r.name).toBe(true);
    }
  });
});

describe('workout lifecycle', () => {
  const at = (s: string) => new Date(`2026-01-05T${s}Z`);
  const bench = C.catalogById.get(C.catalogId('bench-press'))!;
  const routine: C.Routine = {
    id: C.newId(),
    name: 'Push',
    description: '',
    days: [],
    createdAt: at('09:00:00').toISOString(),
    updatedAt: at('09:00:00').toISOString(),
    exercises: [{ id: C.newId(), exerciseId: bench.id, targetSets: 3, repsMin: 5, repsMax: 8, restSec: 180 }],
  };
  it('copies the routine, so later edits to it or the exercise cannot reach the workout', () => {
    const ex = { ...bench };
    const w = C.startWorkout({ routine, exercises: new Map([[ex.id, ex]]), now: at('10:00:00') });
    ex.name = 'Renamed';
    routine.exercises[0]!.targetSets = 9;
    expect(w.exercises[0]).toMatchObject({ name: 'Bench Press', repsMin: 5, restSec: 180 });
    expect(w.exercises[0]!.sets).toHaveLength(3);
    expect(C.workoutSchema.safeParse(w).success).toBe(true);
  });
  it('excludes paused time, including when finished while paused', () => {
    let w = C.startWorkout({ now: at('10:00:00') });
    w = C.resume(C.pause(w, at('10:10:00')), at('10:20:00'));
    expect(C.elapsedMs(w, at('10:30:00').getTime())).toBe(20 * 60_000);
    w = C.finish(C.pause(w, at('10:30:00')), at('11:00:00'));
    expect(w.durationSec).toBe(20 * 60);
    expect(C.finish(w, at('12:00:00'))).toBe(w);
  });
  it('keeps only ticked sets when finishing', () => {
    const w = workout(
      '2026-01-05',
      {
        'bench-press': [
          [100, 5],
          [100, 5, { done: false }],
        ],
        'back-squat': [[100, 5, { done: false }]],
      },
      { status: 'active', completedAt: null, durationSec: null },
    );
    const done = C.finish(w, at('11:00:00'));
    expect(done.exercises).toHaveLength(1);
    expect(done.exercises[0]!.sets).toHaveLength(1);
    expect(C.workoutSchema.safeParse(done).success).toBe(true);
  });
});

describe('logging a past workout', () => {
  const now = new Date(2026, 0, 9, 12, 0, 20);
  const draft = () => {
    const w = workout('2026-01-09', {
      'bench-press': [
        [100, 5],
        [100, 5, { done: false }],
      ],
    });
    return { ...w, status: 'active' as const, completedAt: null, durationSec: null };
  };
  it('dates it by the local day and time given, and keeps only ticked sets', () => {
    const w = C.finishPast(draft(), { day: '2026-01-06', time: '18:30', minutes: 50 }, now)!;
    expect(w).toMatchObject({ status: 'completed', localDate: '2026-01-06', durationSec: 3000 });
    expect(new Date(w.startedAt).getHours()).toBe(18);
    expect(w.exercises[0]!.sets).toMatchObject([{ doneAt: w.completedAt }]);
    expect(C.workoutSchema.safeParse(w).success).toBe(true);
  });
  it('refuses a missing date or time', () => {
    expect(C.finishPast(draft(), { day: '', time: '18:30', minutes: 50 }, now)).toBeNull();
    expect(C.finishPast(draft(), { day: '2026-01-06', time: '', minutes: 50 }, now)).toBeNull();
  });
});

describe('routines from workouts', () => {
  it('gives a valid rep range even to an exercise that was only warmed up', () => {
    const w = workout('2026-01-05', {
      'bench-press': [[40, 10, { type: 'warmup' }]],
      dip: [
        [0, 8],
        [0, 6],
      ],
    });
    const r = C.routineFromWorkout(w);
    expect(C.routineSchema.safeParse(r).success).toBe(true);
    expect(r.exercises[1]).toMatchObject({ targetSets: 2, repsMin: 6, repsMax: 8 });
  });
});

describe('suggestions', () => {
  const last = workout('2026-01-05', {
    'bench-press': [
      [40, 10, { type: 'warmup' }],
      [100, 5],
      [95, 6],
    ],
  });
  const prev = C.latestPerformances([workout('2026-01-01', { 'bench-press': [[1, 1]] }), last]).get(
    C.catalogId('bench-press'),
  );
  const now = (sets: C.WorkoutSet[]) => ({ ...last.exercises[0]!, sets });
  it('matches working sets to working sets even when warm-ups differ', () => {
    const e = now([C.newSet(), C.newSet(), C.newSet({ type: 'warmup' })]);
    expect(C.suggestSet(e, 0, prev)).toEqual({ weightKg: 100, reps: 5 });
    expect(C.suggestSet(e, 1, prev)).toEqual({ weightKg: 95, reps: 6 });
    expect(C.suggestSet(e, 2, prev)).toEqual({ weightKg: 40, reps: 10 });
  });
  it('falls back to the set above, and refuses to log a set it knows nothing about', () => {
    const e = now([C.newSet({ weightKg: 80, reps: 8 }), C.newSet()]);
    expect(C.suggestSet(e, 1, undefined)).toEqual({ weightKg: 80, reps: 8 });
    expect(C.completeSet(C.newSet(), { weightKg: null, reps: 5 }, 'weight')).toBeNull();
    expect(C.completeSet(C.newSet({ reps: 8 }), { weightKg: null, reps: null }, 'bodyweight')).toMatchObject({
      weightKg: 0,
      done: true,
    });
  });
});

describe('records', () => {
  const kinds = (ws: C.Workout[]) =>
    C.analyseRecords(ws)
      .records.filter(C.isImprovement)
      .map((r) => [r.kind, r.value]);
  const first = workout('2026-01-05', { 'bench-press': [[100, 5]] });
  it('treats the first session as a baseline, not an achievement', () => {
    expect(kinds([first])).toEqual([]);
    expect(C.analyseRecords([first]).records.length).toBeGreaterThan(0);
  });
  it('ignores warm-ups and unticked sets', () => {
    expect(
      kinds([
        first,
        workout('2026-01-07', {
          'bench-press': [
            [200, 5, { type: 'warmup' }],
            [200, 5, { done: false }],
            [90, 3],
          ],
        }),
      ]),
    ).toEqual([]);
  });
  it('detects weight, rep, e1RM and volume records', () => {
    expect(kinds([first, workout('2026-01-07', { 'bench-press': [[105, 1]] })])).toEqual([['weight', 105]]);
    const r = kinds([first, workout('2026-01-07', { 'bench-press': [[100, 6]] })]);
    expect(r.map((x) => x[0])).toEqual(['e1rm', 'reps', 'volume']);
  });
  it('gives no rep record for a new lighter weight, or one already beaten at a heavier weight', () => {
    const lighter = workout('2026-01-07', { 'bench-press': [[80, 5]] });
    expect(kinds([first, lighter])).toEqual([]);
    expect(kinds([first, lighter, workout('2026-01-08', { 'bench-press': [[80, 5]] })])).toEqual([]);
  });
  it('recomputes cleanly when a workout is deleted or arrives out of order', () => {
    const typo = workout('2026-01-07', { 'bench-press': [[1000, 5]] });
    const real = workout('2026-01-09', { 'bench-press': [[102.5, 5]] });
    expect(kinds([real, typo, first]).some(([, v]) => v === 102.5)).toBe(false);
    expect(kinds([real, first])).toContainEqual(['weight', 102.5]);
  });
  it('tracks reps on bodyweight lifts', () => {
    const r = kinds([
      workout('2026-01-05', { 'pull-up': [[0, 8]] }),
      workout('2026-01-07', { 'pull-up': [[0, 10]] }),
    ]);
    expect(r).toEqual([['reps', 10]]);
  });
  it('flags live sets the same way', () => {
    const b = C.analyseRecords([first]).bests.get(C.catalogId('bench-press'));
    const heavier = C.newSet({ weightKg: 105, reps: 5, done: true });
    expect(C.setRecords(b, heavier)).toMatchObject([
      { kind: 'weight', value: 105, previous: 100 },
      { kind: 'e1rm', previous: b!.e1rm },
    ]);
    expect(C.setRecords(b, C.newSet({ weightKg: 100, reps: 7, done: true }))[0]).toEqual({
      kind: 'reps',
      value: 7,
      previous: 5,
      weightKg: 100,
    });
    expect(C.setRecords(b, { ...heavier, done: false })).toEqual([]);
    expect(C.setRecords(undefined, heavier)).toEqual([]);
  });
});

describe('analytics', () => {
  it('keeps empty weeks so gaps are visible', () => {
    const b = C.bucketed(
      [
        workout('2026-01-05', { 'bench-press': [[100, 5]] }),
        workout('2026-01-20', { 'bench-press': [[100, 5]] }),
      ],
      'week',
      '2026-01-05',
      '2026-01-25',
    );
    expect(b.map((x) => x.workouts)).toEqual([1, 0, 1]);
  });
  it('separates muscles trained directly from those that only assisted', () => {
    const w = workout('2026-01-05', {
      'bench-press': [
        [100, 5],
        [100, 5],
      ],
      'triceps-pushdown': [[30, 10]],
      'back-squat': [
        [60, 5, { type: 'warmup' }],
        [100, 5, { done: false }],
      ], // nothing that counts
    });
    expect(C.musclesWorked([w])).toEqual({
      main: [
        { muscle: 'chest', sets: 2 },
        { muscle: 'triceps', sets: 1 },
      ],
      secondary: ['shoulders'],
    });
  });
  it('sums up one muscle, keeping direct work apart from help in other lifts', () => {
    const ws = [
      workout('2026-01-07', { 'triceps-pushdown': [[30, 10]] }),
      workout('2026-01-05', {
        'bench-press': [
          [60, 5, { type: 'warmup' }],
          [100, 5],
          [100, 5],
        ],
        'triceps-pushdown': [[25, 10]],
      }),
    ];
    expect(C.muscleSummary(ws, 'triceps')).toEqual({
      sets: 2,
      volumeKg: 550,
      helped: 2,
      lastDay: '2026-01-07',
      lifts: [{ id: C.catalogId('triceps-pushdown'), name: 'Triceps Pushdown', sets: 2 }],
    });
    expect(C.muscleSummary(ws, 'calves')).toEqual({
      sets: 0,
      volumeKg: 0,
      helped: 0,
      lastDay: null,
      lifts: [],
    });
  });
  it('works out what a routine will train, skipping deleted exercises', () => {
    const plan = (exerciseId: string, targetSets: number) => ({
      id: C.newId(),
      exerciseId,
      targetSets,
      repsMin: 5,
      repsMax: 8,
      restSec: null,
    });
    expect(
      C.musclesPlanned(
        [plan(C.catalogId('triceps-pushdown'), 2), plan(C.catalogId('bench-press'), 3), plan(C.newId(), 4)],
        C.catalogById,
      ),
    ).toEqual({
      main: [
        { muscle: 'chest', sets: 3 },
        { muscle: 'triceps', sets: 2 },
      ],
      secondary: ['shoulders'],
    });
  });
  it('builds per-exercise history', () => {
    const h = C.exerciseHistory(
      [
        workout('2026-01-05', {
          'bench-press': [
            [100, 5],
            [110, 1],
          ],
        }),
      ],
      C.catalogId('bench-press'),
    );
    expect(h[0]).toMatchObject({ topWeightKg: 110, volumeKg: 610, sets: 2 });
    expect(h[0]!.e1rmKg).toBeCloseTo(116.67, 1);
  });
});
