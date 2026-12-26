import { isWorkingSet, workingSets, workoutVolume, estimate1rm } from '../calc';
import { weekOf, type Day } from '../dates';
import { analyseRecords, byCompletion, isImprovement } from '../records';
import type { Settings, Unlock, Workout, XpEvent } from '../schemas';
import { ACHIEVEMENTS, type Metrics } from './achievements';
import { PROGRESSION } from './config';
import { computeRank, type RankInfo } from './ranks';
import { levelFor, type LevelInfo } from './levels';
import { computeStreak, counts, summariseWeeks, type StreakInfo } from './weeks';

export interface EvaluateInput {
  workouts: Workout[];
  settings: Settings;
  xp: Pick<XpEvent, 'key' | 'at'>[];
  unlocks: Pick<Unlock, 'id'>[];
}
export interface Evaluation {
  xp: XpEvent[];
  unlocks: Unlock[];
  metrics: Metrics;
}

/**
 * Works out which rewards history has earned that haven't been granted yet.
 *
 * Deterministic and idempotent: rewards are keyed by day, week or achievement, so re-running it,
 * syncing twice, or deleting and re-logging a workout can never pay out again. A workout moved to
 * another day is recognised by its finish time, which doesn't change. The server runs this
 * itself and ignores any totals a client claims.
 */
export function evaluateProgression({ workouts, settings, xp, unlocks }: EvaluateInput): Evaluation {
  const cfg = PROGRESSION.xp;
  const granted = new Set(xp.map((e) => e.key));
  const held = new Set(unlocks.map((u) => u.id));
  const newXp: XpEvent[] = [];
  const newUnlocks: Unlock[] = [];
  const grant = (e: XpEvent) => {
    if (granted.has(e.key)) return;
    granted.add(e.key);
    newXp.push(e);
  };

  const history = workouts.filter(counts).sort(byCompletion);
  const improvements = groupBy(analyseRecords(history).records.filter(isImprovement), (r) => r.workoutId);
  const lastDay = history.reduce<Day>((d, w) => (w.localDate > d ? w.localDate : d), '0001-01-01');
  const weeks = history.length ? summariseWeeks(history, settings, lastDay) : [];
  const weekInfo = new Map(weeks.map((w) => [w.week, w]));
  const streakAt = new Map<Day, number>();
  let run = 0;
  for (const w of weeks) {
    if (w.status === 'met') run++;
    else if (w.status === 'missed') run = 0;
    streakAt.set(w.week, run);
  }

  const trainedOn = new Set(history.map((w) => w.localDate));
  const paidAt = groupBy(xp, (e) => e.at);

  const metrics: Metrics = { workouts: 0, streakWeeks: 0, records: 0, gainPct: 0, volumeKg: 0, sets: 0 };
  const firstMax = new Map<string, number>();
  const countKeys = (prefix: string) => [...granted].filter((k) => k.startsWith(prefix)).length;

  for (const w of history) {
    const at = w.completedAt!;
    const day = w.localDate;
    const week = weekOf(day);

    // What this workout earned before, perhaps on a day it has since been moved from.
    const paid = (paidAt.get(at) ?? []).map((e) => e.key.split(':'));
    const paidDays = paid.filter(([kind]) => kind === 'day') as [string, Day, Day][];
    const dayPaid = paidDays.some(([, , d]) => !trainedOn.has(d));

    if (!dayPaid && countKeys(`day:${week}:`) < cfg.maxRewardedDaysPerWeek)
      grant({
        key: `day:${week}:${day}`,
        kind: 'workout',
        day,
        at,
        label: w.name,
        amount: cfg.workoutBase + cfg.perSet * Math.min(workingSets(w), cfg.maxRewardedSets),
      });

    const prs = improvements.get(w.id) ?? [];
    for (const [exerciseId, rs] of groupBy(prs, (r) => r.exerciseId))
      if (
        !paid.some(([kind, , id]) => kind === 'pr' && id === exerciseId) &&
        countKeys(`pr:${day}:`) < cfg.maxRecordsPerDay
      )
        grant({
          key: `pr:${day}:${exerciseId}`,
          kind: 'record',
          amount: cfg.record,
          label: rs[0]!.exerciseName,
          day,
          at,
        });

    const info = weekInfo.get(week)!;
    if (info.metOn && day >= info.metOn) {
      // Moving a workout out of a week that paid its bonus can't earn a second one next door.
      const weekPaid = history.some(
        (x) =>
          weekOf(x.localDate) === week &&
          (paidAt.get(x.completedAt!) ?? []).some(({ key }) => {
            const [kind, from] = key.split(':') as [string, Day];
            return (
              kind === 'day' && from !== week && granted.has(`week:${from}`) && !weekInfo.get(from)?.metOn
            );
          }),
      );
      if (!weekPaid)
        grant({
          key: `week:${week}`,
          kind: 'week',
          amount: cfg.weeklyTargetMet,
          label: `${info.target} of ${info.target} days`,
          day,
          at,
        });
      metrics.streakWeeks = Math.max(metrics.streakWeeks, streakAt.get(week)!);
    }

    metrics.workouts++;
    metrics.records += prs.length;
    metrics.sets += workingSets(w);
    metrics.volumeKg += workoutVolume(w);
    for (const e of w.exercises) {
      const best = Math.max(
        0,
        ...e.sets.filter(isWorkingSet).map((s) => estimate1rm(s.weightKg ?? 0, s.reps!) ?? 0),
      );
      if (!best) continue;
      const base = firstMax.get(e.exerciseId);
      if (base === undefined) firstMax.set(e.exerciseId, best);
      // Added weight on a bodyweight lift starts near zero, so percentages there mean nothing.
      else if (e.tracking === 'weight') metrics.gainPct = Math.max(metrics.gainPct, (best / base - 1) * 100);
    }

    for (const x of ACHIEVEMENTS) {
      if (held.has(x.id) || metrics[x.metric] + 1e-6 < x.goal) continue;
      held.add(x.id);
      newUnlocks.push({ id: x.id, at });
      grant({ key: `ach:${x.id}`, kind: 'achievement', amount: x.xp, label: x.name, day, at });
    }
  }
  return { xp: newXp, unlocks: newUnlocks, metrics };
}

export interface Standing {
  level: LevelInfo;
  rank: RankInfo;
  streak: StreakInfo;
}

export function computeStanding(
  workouts: Workout[],
  settings: Settings,
  xp: XpEvent[],
  today: Day,
): Standing {
  const streak = computeStreak(workouts, settings, today);
  return {
    level: levelFor(xp.reduce((t, e) => t + e.amount, 0)),
    rank: computeRank(xp, streak.weeks, today),
    streak,
  };
}

/** `Map.groupBy` without requiring a 2024+ browser. */
function groupBy<T>(items: T[], key: (item: T) => string): Map<string, T[]> {
  const out = new Map<string, T[]>();
  for (const item of items) {
    const list = out.get(key(item));
    if (list) list.push(item);
    else out.set(key(item), [item]);
  }
  return out;
}
