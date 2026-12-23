import { describe, expect, it } from 'vitest';
import * as C from '../src';
import { workout } from './helpers';

const routine = (name: string): C.Routine => ({
  id: C.newId(),
  name,
  description: '',
  days: [],
  exercises: [],
  createdAt: '2026-01-01T00:00:00.000Z',
  updatedAt: '2026-01-01T00:00:00.000Z',
});
const [push, pull, legs] = ['Push', 'Pull', 'Legs'].map(routine) as [C.Routine, C.Routine, C.Routine];
const did = (r: C.Routine, day: string, over: Partial<C.Workout> = {}) =>
  workout(day, { 'bench-press': [[60, 5]] }, { routineId: r.id, name: r.name, ...over });
const PPLR = [push, pull, legs, null];
const at = (history: C.Workout[], today: string, slots: (C.Routine | null)[] = PPLR) =>
  C.cycleAt(slots, history, today)!;
const week = (c: C.Cycle, day: string, n = 5) =>
  Array.from({ length: n }, (_, i) => {
    const r = C.plannedOn(c, C.addDays(day, i));
    return r === undefined ? '-' : (r?.name ?? 'rest');
  });

describe('repeating cycle', () => {
  it('starts at the top and runs across week boundaries', () =>
    expect(week(at([], '2026-01-09'), '2026-01-09', 6)).toEqual([
      'Push',
      'Pull',
      'Legs',
      'rest',
      'Push',
      'Pull',
    ]));
  it('moves on to tomorrow once today is done', () => {
    const c = at([did(push, '2026-01-05')], '2026-01-05');
    expect(week(c, '2026-01-05')).toEqual(['-', 'Pull', 'Legs', 'rest', 'Push']);
    expect(c.next).toEqual({ routine: pull, day: '2026-01-06' });
  });
  it('rests the day after legs, then carries on', () => {
    const h = [did(legs, '2026-01-07')];
    expect(week(at(h, '2026-01-08'), '2026-01-08', 2)).toEqual(['rest', 'Push']);
    expect(week(at(h, '2026-01-09'), '2026-01-09', 2)).toEqual(['Push', 'Pull']);
  });
  it('waits after a missed day instead of skipping the session', () =>
    expect(week(at([did(push, '2026-01-05')], '2026-01-12'), '2026-01-12', 2)).toEqual(['Pull', 'Legs']));
  it('follows someone who trains through a rest day or jumps ahead', () => {
    expect(at([did(legs, '2026-01-07'), did(push, '2026-01-08')], '2026-01-08').next.routine).toBe(pull);
    expect(at([did(push, '2026-01-05'), did(legs, '2026-01-06')], '2026-01-07').next).toEqual({
      routine: push,
      day: '2026-01-08',
    });
  });
  it('ignores a repeated session on one day, and workouts outside the plan', () => {
    const six = [push, pull, legs, push, pull, legs, null];
    const h = [
      did(push, '2026-01-05'),
      did(push, '2026-01-05', { completedAt: '2026-01-05T12:00:00.000Z' }),
      did(routine('Abs'), '2026-01-06'),
    ];
    expect(at(h, '2026-01-06', six).position).toBe(1);
  });
  it('keeps its place by name when a routine was made again', () =>
    expect(at([did(routine('push '), '2026-01-05')], '2026-01-06').next.routine).toBe(pull));
  it('leaves out deleted routines, and is off when only rest remains', () => {
    const s = { ...C.defaultSettings(), cycle: [push.id, pull.id, null] };
    expect(C.cycleSlots(s, [pull])).toEqual([pull, null]);
    expect(C.cycleSlots(s, [])).toEqual([]);
    expect(C.cycleAt([], [], '2026-01-05')).toBeNull();
  });
  it('sets a weekly target that following the plan always meets', () => {
    expect(C.cycleTarget(PPLR)).toBe(5);
    expect(C.cycleTarget([push, null])).toBe(3);
    expect(C.cycleTarget([push, pull, legs, push, pull, legs, null])).toBe(6);
    expect(C.cycleTarget([push, pull, legs])).toBe(6);
  });
  it('never raises the target of a week already under way', () => {
    const before = C.withTarget(C.defaultSettings(), 3, '2026-01-05');
    const s = C.withCycle(before, [push.id, pull.id, legs.id, null], '2026-01-15');
    expect([C.targetFor(s, '2026-01-12'), C.targetFor(s, '2026-01-19')]).toEqual([3, 5]);
    expect(C.targetFor(C.withCycle(C.defaultSettings(), [push.id, null], '2026-01-15'), '2026-01-12')).toBe(
      3,
    );
  });
  it('accepts settings saved before cycles existed', () => {
    const { cycle: _, ...old } = C.defaultSettings();
    expect(C.settingsSchema.parse(old).cycle).toEqual([]);
  });
  it('keeps a merged plan pointing at the right routines', () => {
    const twin = { ...push, id: C.newId() };
    const snap = (r: C.Routine, settings: C.Settings | null = null) => ({
      exercises: [],
      routines: [r],
      workouts: [],
      settings,
    });
    const p = C.planMerge(
      {
        ...snap(push, { ...C.defaultSettings(), cycle: [push.id, null] }),
        workouts: [did(push, '2026-01-05')],
      },
      snap(twin),
    );
    expect(p.settings!.cycle).toEqual([twin.id, null]);
    expect(p.workouts[0]!.routineId).toBe(twin.id);
  });
});
