import { addDays, daysBetween, weekOf, type Day } from './dates';
import { targetFor, withTarget } from './progression/weeks';
import type { Routine, Settings, Workout } from './schemas';
import { byCompletion } from './records';

/**
 * A repeating plan such as push, pull, legs, rest. It follows what was actually trained rather than
 * the calendar: rest days pass by themselves, and a missed session simply waits for the next day.
 */
export interface Cycle {
  /** The plan with any deleted routines left out; null is a rest day. */
  slots: (Routine | null)[];
  /** The slot that falls on `from`. */
  position: number;
  /** The first day still to be planned: today, or tomorrow once today's session is done. */
  from: Day;
  next: { routine: Routine; day: Day };
}

const norm = (s: string) => s.trim().toLowerCase();

export function cycleSlots(settings: Settings, routines: Routine[]): (Routine | null)[] {
  const byId = new Map(routines.map((r) => [r.id, r]));
  const slots = settings.cycle.flatMap((id) => (id === null ? [null] : (byId.get(id) ?? [])));
  return slots.some(Boolean) ? slots : [];
}

/** Where the plan stands, or null when there isn't one. */
export function cycleAt(slots: (Routine | null)[], history: Workout[], today: Day): Cycle | null {
  const n = slots.length;
  if (!slots.some(Boolean)) return null;
  // Matching names too keeps the place when a routine was deleted and made again, or imported.
  const ids = new Set(slots.map((r) => r?.id));
  const isSlot = (r: Routine | null, w: Workout) =>
    !!r &&
    (w.routineId !== null && ids.has(w.routineId) ? r.id === w.routineId : norm(r.name) === norm(w.name));

  let position = 0;
  let last = null as { day: Day; slot: number } | null;
  for (const w of [...history].sort(byCompletion)) {
    if (last?.day === w.localDate && isSlot(slots[last.slot]!, w)) continue; // the same session again that day
    for (let k = 0; k < n; k++) {
      const slot = (position + k) % n;
      if (!isSlot(slots[slot]!, w)) continue;
      last = { day: w.localDate, slot };
      position = (slot + 1) % n;
      break;
    }
  }

  let from = last ? addDays(last.day, 1) : today;
  while (from < today && !slots[position]) {
    position = (position + 1) % n;
    from = addDays(from, 1);
  }
  if (from < today) from = today;
  const wait = slots.findIndex((_, k) => slots[(position + k) % n]);
  return {
    slots,
    position,
    from,
    next: { routine: slots[(position + wait) % n]!, day: addDays(from, wait) },
  };
}

/** What the plan holds for a day still to come: a routine, null for rest, or undefined for the past. */
export function plannedOn(cycle: Cycle, day: Day): Routine | null | undefined {
  const ahead = daysBetween(cycle.from, day);
  return ahead < 0 ? undefined : cycle.slots[(cycle.position + ahead) % cycle.slots.length];
}

/**
 * The fewest training days any seven days of the plan contain, so keeping to it always meets the
 * target however the weeks happen to fall. Capped at six to leave everyone a day off.
 */
export function cycleTarget(slots: readonly unknown[]): number {
  const perWeek = slots.map(
    (_, start) =>
      Array.from({ length: 7 }, (_, d) => slots[(start + d) % slots.length]).filter(Boolean).length,
  );
  return Math.min(6, Math.max(1, Math.min(...perWeek)));
}

/** Saves a cycle and the target it implies. A raised target waits until Monday, so it can't cost a streak mid-week. */
export function withCycle(settings: Settings, cycle: Settings['cycle'], today: Day): Settings {
  const next = { ...settings, cycle };
  if (!cycle.some(Boolean)) return next;
  const target = cycleTarget(cycle);
  const current = targetFor(settings, weekOf(today));
  return withTarget(next, target, current && target > current ? addDays(today, 7) : today);
}
