import { describe, expect, it } from 'vitest';
import * as C from '../src';
import { settings, week, workout } from './helpers';

const evaluate = (
  workouts: C.Workout[],
  s = settings(null),
  xp: C.XpEvent[] = [],
  unlocks: C.Unlock[] = [],
) => C.evaluateProgression({ workouts, settings: s, xp, unlocks });

describe('levels', () => {
  it('needs progressively more XP', () => {
    expect([1, 2, 3, 4].map(C.xpForLevel)).toEqual([0, 200, 450, 750]);
    expect(C.levelFor(199).level).toBe(1);
    expect(C.levelFor(200)).toMatchObject({ level: 2, into: 0, needed: 250 });
  });
});

describe('streaks', () => {
  const s = settings(2);
  it('counts weeks that meet the target and leaves the current week open', () => {
    const r = C.computeStreak(
      [...week('2026-01-05', 2), ...week('2026-01-12', 3), ...week('2026-01-19', 1)],
      s,
      '2026-01-21',
    );
    expect(r).toMatchObject({ current: 2, longest: 2 });
    expect(r.thisWeek.status).toBe('open');
  });
  it('resets after a missed week but remembers the longest', () => {
    const r = C.computeStreak(
      [...week('2026-01-05', 2), ...week('2026-01-12', 2), ...week('2026-01-26', 2)],
      s,
      '2026-01-28',
    );
    expect(r).toMatchObject({ current: 1, longest: 2 });
  });
  it('lets a planned rest week pass without breaking or extending', () => {
    const r = C.computeStreak(
      [...week('2026-01-05', 2), ...week('2026-01-19', 2)],
      settings(2, '2026-01-05', ['2026-01-12']),
      '2026-01-21',
    );
    expect(r.current).toBe(2);
  });
  it('counts days, so two sessions in one day are one', () => {
    const twice = [workout('2026-01-05', { dip: [[0, 5]] }), workout('2026-01-05', { dip: [[0, 5]] })];
    expect(C.computeStreak(twice, s, '2026-01-06').thisWeek.days).toBe(1);
  });
  it('does not judge past weeks by a new target, or punish a partial first week', () => {
    let x = settings(1);
    x = C.withTarget(x, 5, '2026-01-14');
    const r = C.computeStreak([...week('2026-01-05', 1), ...week('2026-01-12', 5)], x, '2026-01-15');
    expect(r.current).toBe(2);
    expect(
      C.computeStreak([], C.withTarget(settings(null), 3, '2026-01-09'), '2026-01-13').weeks[0]!.status,
    ).toBe('none');
  });
  it('limits rest weeks to two in any eight', () => {
    const r = settings(2, '2026-01-05', ['2026-01-05', '2026-01-12']);
    expect(C.canRest(r, '2026-01-19')).toBe(false);
    expect(C.canRest(r, '2026-03-09')).toBe(true);
    // The third may come exactly eight weeks after the first, and an earlier week counts just the same.
    expect(C.canRest(r, '2026-02-23')).toBe(false);
    expect(C.canRest(r, '2026-03-02')).toBe(true);
    expect(C.canRest(r, '2025-12-29')).toBe(false);
    expect(C.restWeeksValid(settings(2, '2026-01-05', ['2026-01-12', '2026-01-05', '2026-01-19']))).toBe(
      false,
    );
  });
  it('checks the longest list of rest weeks quickly', () => {
    const weeks = Array.from({ length: 1000 }, (_, i) => C.addDays('1970-01-05', i * 28));
    const start = performance.now();
    expect(C.restWeeksValid(settings(2, '1970-01-05', weeks))).toBe(true);
    expect(performance.now() - start).toBeLessThan(500);
  });
});

describe('rewards', () => {
  it('never grants the same thing twice', () => {
    const ws = [...week('2026-01-05', 3), workout('2026-01-12', { 'bench-press': [[80, 5]] })];
    const a = evaluate(ws, settings(3));
    expect(a.xp.length).toBeGreaterThan(0);
    const b = evaluate(ws, settings(3), a.xp, a.unlocks);
    expect(b.xp).toEqual([]);
    expect(b.unlocks).toEqual([]);
    expect(new Set(a.xp.map((e) => e.key)).size).toBe(a.xp.length);
  });
  it('gives nothing extra for re-logging a deleted workout', () => {
    const a = evaluate([workout('2026-01-05', { 'bench-press': [[60, 5]] })]);
    expect(
      evaluate([workout('2026-01-05', { 'bench-press': [[60, 5]] })], settings(null), a.xp, a.unlocks).xp,
    ).toEqual([]);
  });
  it('does not pay twice for a workout moved to another day', () => {
    const s = settings(2);
    const base = [workout('2026-01-05', { 'bench-press': [[60, 5]] })];
    const late = workout('2026-01-12', { 'bench-press': [[70, 5]] }); // Monday, so it can move to last week
    const next = workout('2026-01-13', { 'bench-press': [[70, 5]] });
    const all = [...base, late, next];
    const { xp, unlocks } = evaluate(all, s);
    expect(xp.map((x) => x.key)).toContain('week:2026-01-12');
    const moved = [...base, { ...late, localDate: '2026-01-11' }, next];
    expect(evaluate(moved, s, xp, unlocks).xp).toEqual([]);
    // Training again makes that second week whole, so both weeks have earned their bonus.
    const more = evaluate([...moved, workout('2026-01-15', { 'bench-press': [[60, 5]] })], s, xp, unlocks);
    expect(more.xp.map((x) => x.key)).toContain('week:2026-01-05');
  });
  it('pays for both days once two sessions on one day are split', () => {
    const early = workout('2026-01-06', { 'bench-press': [[60, 5]] });
    const late = workout('2026-01-06', { dip: [[0, 5]] }, { completedAt: '2026-01-06T23:50:00.000Z' });
    const { xp, unlocks } = evaluate([early, late]);
    const split = evaluate([{ ...early, localDate: '2026-01-05' }, late], undefined, xp, unlocks);
    expect(split.xp.filter((x) => x.kind === 'workout').map((x) => x.day)).toEqual(['2026-01-05']);
  });
  it('offers only the days beside the start, and none still to come', () => {
    const w = workout('2026-01-06', { dip: [[0, 5]] });
    w.startedAt = new Date(2026, 0, 6, 0, 10).toISOString();
    expect(C.daysFor(w, '2026-01-06')).toEqual(['2026-01-05', '2026-01-06']);
    expect(C.daysFor(w, '2026-02-01')).toContain('2026-01-05');
  });
  it('rewards one session a day, six days a week, and caps sets', () => {
    const long = workout(
      '2026-01-05',
      { 'bench-press': Array.from({ length: 40 }, () => [60, 5] as [number, number]) },
      { completedAt: '2026-01-05T10:30:00.000Z' },
    );
    const days = evaluate([long, ...week('2026-01-05', 7)]).xp.filter((e) => e.kind === 'workout');
    expect(days).toHaveLength(6);
    expect(Math.max(...days.map((d) => d.amount))).toBe(130);
  });
  it('ignores workouts with nothing completed', () => {
    expect(evaluate([workout('2026-01-05', { 'bench-press': [[60, 5, { done: false }]] })]).xp).toEqual([]);
  });
  it('unlocks milestones on the workout that reached them', () => {
    const ws = Array.from({ length: 10 }, (_, i) =>
      workout(C.addDays('2026-01-05', i), { 'bench-press': [[60, 5]] }),
    );
    const u = evaluate(ws).unlocks;
    expect(u.find((x) => x.id === 'workouts-1')!.at).toBe(ws[0]!.completedAt);
    expect(u.find((x) => x.id === 'workouts-10')!.at).toBe(ws[9]!.completedAt);
  });
  it('unlocks consistency after five straight weeks, not before', () => {
    const w = (n: number) =>
      evaluate(
        Array.from({ length: n }, (_, i) => week(C.addDays('2026-01-05', i * 7), 2)).flat(),
        settings(2),
      ).unlocks.map((u) => u.id);
    expect(w(4)).not.toContain('streak-30d');
    expect(w(5)).toContain('streak-30d');
  });
});

describe('rank', () => {
  const s = settings(2);
  const base = Array.from({ length: 12 }, (_, i) => week(C.addDays('2026-01-05', i * 7), 2)).flat();
  const { xp } = evaluate(base, s);
  const total = xp.reduce((t, e) => t + e.amount, 0);
  const rank = (today: string, set = s) => C.computeStanding(base, set, xp, today).rank;
  it('matches XP while consistent, with one week of grace', () => {
    expect(rank('2026-03-29').points).toBe(total);
    expect(rank('2026-04-08').points).toBe(total);
  });
  it('slips after repeated lapses, never below the floor, and leaves XP alone', () => {
    expect(rank('2026-04-15').points).toBeLessThan(total);
    expect(rank('2030-01-01').points).toBe(Math.round(total * C.PROGRESSION.rank.floor));
    expect(C.computeStanding(base, s, xp, '2030-01-01').level.xp).toBe(total);
  });
  it('warns in the week that would cost points, until that week is good enough', () => {
    expect(rank('2026-03-31').decay).toBe('none');
    expect(rank('2026-04-08').decay).toBe('soon');
    expect(rank('2026-04-15').decay).toBe('slipping');
    const back = [...base, ...week('2026-04-13', 2)];
    expect(C.computeStanding(back, s, xp, '2026-04-15').rank.decay).toBe('none');
    const resting = settings(2, '2026-01-05', ['2026-04-06']);
    expect(rank('2026-04-08', resting).decay).toBe('none');
  });
  it('is protected by planned rest', () => {
    expect(rank('2026-04-15', settings(2, '2026-01-05', ['2026-03-30', '2026-04-06'])).points).toBe(total);
  });
  it('pays far less for a token workout than a full one', () => {
    const xpFor = (sets: number) => {
      const w = workout('2026-01-05', {
        'bench-press': Array.from({ length: sets }, () => [60, 5] as [number, number]),
      });
      const { xp } = C.evaluateProgression({
        workouts: [w],
        settings: C.defaultSettings(),
        xp: [],
        unlocks: [],
      });
      return xp.find((x) => x.kind === 'workout')!.amount;
    };
    expect([1, 15, 20].map(xpFor)).toEqual([46, 130, 130]);
  });
  it('spans Bronze III to a single Master rank', () => {
    expect(C.PROGRESSION.rank.thresholds).toHaveLength(16);
    expect(C.rankAt(0).name).toBe('Bronze III');
    expect(C.rankAt(1e6)).toMatchObject({ name: 'Master', next: null, progress: 1 });
    expect(C.rankAt(65999)).toMatchObject({ name: 'Diamond I', next: { name: 'Master', at: 66000 } });
    expect(C.rankAt(66000).name).toBe('Master');
  });
});

describe('merging guest data', () => {
  const now = '2026-01-05T10:00:00.000Z';
  const custom = (over: Partial<C.Exercise> = {}): C.Exercise => ({
    ...C.CATALOG[0]!,
    id: C.newId(),
    name: 'Zercher Squat',
    createdAt: now,
    updatedAt: now,
    ...over,
  });
  const routine = (exerciseId: string, over: Partial<C.Routine> = {}): C.Routine => ({
    id: C.newId(),
    name: 'Legs',
    description: '',
    days: [],
    createdAt: now,
    updatedAt: now,
    exercises: [{ id: C.newId(), exerciseId, targetSets: 3, repsMin: 5, repsMax: 5, restSec: null }],
    ...over,
  });
  const snap = (o: Partial<C.Snapshot> = {}): C.Snapshot => ({
    exercises: [],
    routines: [],
    workouts: [],
    settings: null,
    ...o,
  });

  it('moves everything into an empty account, including settings', () => {
    const e = custom();
    const g = snap({
      exercises: [e],
      routines: [routine(e.id)],
      workouts: week('2026-01-05', 2),
      settings: settings(3),
    });
    expect(C.planMerge(g, snap())).toMatchObject({
      exercises: g.exercises,
      routines: g.routines,
      workouts: g.workouts,
      settings: g.settings,
      skipped: 0,
    });
  });
  it('adds nothing on a second run', () => {
    const e = custom();
    const g = snap({ exercises: [e], routines: [routine(e.id)], workouts: week('2026-01-05', 2) });
    expect(C.planMerge(g, g)).toMatchObject({ exercises: [], routines: [], workouts: [], skipped: 4 });
  });
  it('points guest data at a matching account exercise instead of duplicating it', () => {
    const mine = custom({ name: 'zercher  squat' });
    const theirs = custom();
    const w = week('2026-01-05', 1);
    w[0]!.exercises[0]!.exerciseId = theirs.id;
    const p = C.planMerge(
      snap({ exercises: [theirs], routines: [routine(theirs.id)], workouts: w }),
      snap({ exercises: [mine], routines: [routine(mine.id, { name: 'Other' })] }),
    );
    expect(p.exercises).toEqual([]);
    expect(p.routines[0]!.exercises[0]!.exerciseId).toBe(mine.id);
    expect(p.workouts[0]!.exercises[0]!.exerciseId).toBe(mine.id);
  });
  it('keeps both routines when names clash but contents differ', () => {
    const p = C.planMerge(
      snap({ routines: [routine(C.catalogId('back-squat'))] }),
      snap({ routines: [routine(C.catalogId('leg-press'))] }),
    );
    expect(p.routines[0]!.name).toBe('Legs (guest)');
  });
  it('never replaces settings on an account already in use', () => {
    expect(
      C.planMerge(
        snap({ settings: settings(5) }),
        snap({ settings: settings(3), workouts: week('2026-01-05', 1) }),
      ).settings,
    ).toBeNull();
  });
});
