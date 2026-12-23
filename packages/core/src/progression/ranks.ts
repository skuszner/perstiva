import { addDays, weekOf, type Day } from '../dates';
import type { XpEvent } from '../schemas';
import { PROGRESSION } from './config';
import type { WeekSummary } from './weeks';

export const TIERS = ['Bronze', 'Silver', 'Gold', 'Platinum', 'Diamond', 'Master'] as const;
export type Tier = (typeof TIERS)[number];
const DIVISIONS = ['III', 'II', 'I'] as const;

/**
 * What this week holds unless something changes: `soon` is the first week that would cost points,
 * `slipping` means some have already gone. A week that's already good enough is `none`.
 */
export type Decay = 'none' | 'soon' | 'slipping';

export interface RankInfo {
  index: number;
  tier: Tier;
  name: string;
  points: number;
  peak: number;
  /** Null at the very top. */
  next: { name: string; at: number } | null;
  progress: number;
  decay: Decay;
}

/** Master is the summit, so it has no steps of its own. */
export const rankName = (i: number): string => {
  const tier = TIERS[Math.floor(i / 3)]!;
  return tier === 'Master' ? tier : `${tier} ${DIVISIONS[i % 3]}`;
};

export function rankAt(points: number, peak = points, decay: Decay = 'none'): RankInfo {
  const t = PROGRESSION.rank.thresholds;
  let index = 0;
  while (index + 1 < t.length && points >= t[index + 1]!) index++;
  const from = t[index]!;
  const to = t[index + 1];
  return {
    index,
    tier: TIERS[Math.floor(index / 3)]!,
    name: rankName(index),
    points,
    peak,
    next: to === undefined ? null : { name: rankName(index + 1), at: to },
    progress: to === undefined ? 1 : (points - from) / (to - from),
    decay,
  };
}

/**
 * Rank points grow one-for-one with XP and erode gently after repeated lapsed weeks. XP and level
 * are untouched. Planned rest weeks and the first lapsed week cost nothing.
 */
export function computeRank(xp: XpEvent[], weeks: WeekSummary[], today: Day): RankInfo {
  const { graceWeeks, weeklyDecay, floor } = PROGRESSION.rank;
  const gained = new Map<Day, number>();
  for (const e of xp) gained.set(weekOf(e.day), (gained.get(weekOf(e.day)) ?? 0) + e.amount);
  const summaries = new Map(weeks.map((w) => [w.week, w]));
  const thisWeek = weekOf(today);
  const start = [...gained.keys(), thisWeek].sort()[0]!;
  const end = [...gained.keys(), thisWeek].sort().at(-1)!;

  let points = 0;
  let peak = 0;
  let lapsed = 0;
  for (let week = start; week <= end; week = addDays(week, 7)) {
    points += gained.get(week) ?? 0;
    peak = Math.max(peak, points);
    if (week >= thisWeek) continue;
    const s = summaries.get(week);
    const status = s?.status ?? 'none';
    const isLapse = status === 'missed' || (status === 'none' && !s?.days);
    if (isLapse) {
      if (++lapsed > graceWeeks) {
        const shortfall = s?.target ? 1 - s.days / s.target : 1;
        points = Math.max(peak * floor, points * (1 - weeklyDecay * shortfall));
      }
    } else if (status !== 'rest') lapsed = 0;
  }
  const now = summaries.get(thisWeek);
  const safe = now?.status === 'met' || now?.status === 'rest' || (!now?.target && !!now?.days);
  const decay = safe || lapsed < graceWeeks ? 'none' : lapsed === graceWeeks ? 'soon' : 'slipping';
  return rankAt(Math.round(points), Math.round(peak), decay);
}
