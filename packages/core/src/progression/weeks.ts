import { addDays, weekOf, weeksInRange, type Day } from '../dates';
import { isWorkingSet } from '../calc';
import type { Settings, Workout } from '../schemas';
import { PROGRESSION } from './config';

export type WeekStatus =
  | 'met' // reached the target
  | 'missed' // closed below target
  | 'rest' // planned rest: neither extends nor breaks a streak
  | 'open' // the current week, still in play
  | 'none'; // no target was set

export interface WeekSummary {
  week: Day;
  days: number;
  target: number | null;
  status: WeekStatus;
  metOn: Day | null;
}

export const counts = (w: Workout): boolean =>
  w.status === 'completed' && w.exercises.some((e) => e.sets.some(isWorkingSet));

export function targetFor(settings: Settings, week: Day): number | null {
  let best: { from: Day; target: number | null } | undefined;
  for (const t of settings.weeklyTargets) if (t.from <= week && (!best || t.from >= best.from)) best = t;
  return best?.target ?? null;
}

/** Changing a target affects this week onwards and never rewrites earlier weeks. */
export function withTarget(settings: Settings, target: number | null, today: Day): Settings {
  const from = weekOf(today);
  return {
    ...settings,
    weeklyTargets: [...settings.weeklyTargets.filter((t) => t.from < from), { from, target }],
  };
}

/** Training days (not sessions) per week, from the first activity or target through this week. */
export function summariseWeeks(workouts: Workout[], settings: Settings, today: Day): WeekSummary[] {
  const byWeek = new Map<Day, Set<Day>>();
  for (const w of workouts.filter(counts)) {
    const k = weekOf(w.localDate);
    byWeek.set(k, (byWeek.get(k) ?? new Set()).add(w.localDate));
  }
  const thisWeek = weekOf(today);
  const firstTarget = settings.weeklyTargets
    .filter((t) => t.target)
    .map((t) => t.from)
    .sort()[0];
  const first = [...byWeek.keys(), firstTarget ?? thisWeek, thisWeek].sort()[0]!;
  const last = [...byWeek.keys(), thisWeek].sort().at(-1)!;

  return weeksInRange(first, last).map((week) => {
    const dates = [...(byWeek.get(week) ?? [])].sort();
    const target = targetFor(settings, week);
    const metOn = target && dates.length >= target ? dates[target - 1]! : null;
    let status: WeekStatus;
    if (metOn) status = 'met';
    else if (settings.restWeeks.includes(week)) status = 'rest';
    else if (week >= thisWeek) status = target ? 'open' : 'none';
    // Someone who sets a target on a Friday shouldn't start with a missed week.
    else if (!target || week === firstTarget) status = 'none';
    else status = 'missed';
    return { week, days: dates.length, target, status, metOn };
  });
}

export interface StreakInfo {
  current: number;
  longest: number;
  weeks: WeekSummary[];
  thisWeek: WeekSummary;
}

export function computeStreak(workouts: Workout[], settings: Settings, today: Day): StreakInfo {
  const weeks = summariseWeeks(workouts, settings, today);
  let current = 0;
  let longest = 0;
  for (const w of weeks) {
    if (w.status === 'met') longest = Math.max(longest, ++current);
    else if (w.status === 'missed') current = 0;
  }
  return { current, longest, weeks, thisWeek: weeks.find((w) => w.week === weekOf(today))! };
}

/** Rest weeks are capped within a rolling window, so they protect recovery rather than replace training. */
export function restWeeksValid({ restWeeks }: Pick<Settings, 'restWeeks'>): boolean {
  const { maxWeeks, windowWeeks } = PROGRESSION.rest;
  const all = [...new Set(restWeeks)].sort();
  // In order, it's enough to check that the week after a full allowance falls outside the window.
  return all.every((w, i) => {
    const next = all[i + maxWeeks];
    return next === undefined || next >= addDays(w, windowWeeks * 7);
  });
}

export const canRest = ({ restWeeks }: Settings, week: Day): boolean =>
  restWeeks.includes(week) || restWeeksValid({ restWeeks: [...restWeeks, week] });
