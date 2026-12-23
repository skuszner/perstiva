export type Rarity = 'common' | 'uncommon' | 'rare' | 'epic' | 'legendary';
export type AchievementGroup = 'workouts' | 'consistency' | 'strength' | 'volume';

/** Running totals an achievement can be measured against. */
export interface Metrics {
  workouts: number;
  streakWeeks: number;
  records: number;
  /** Best estimated-1RM gain on any one exercise since its first session, in percent. */
  gainPct: number;
  volumeKg: number;
  sets: number;
}
export type Metric = keyof Metrics;

export interface Achievement {
  id: string;
  name: string;
  description: string;
  group: AchievementGroup;
  rarity: Rarity;
  metric: Metric;
  goal: number;
  xp: number;
}

const XP: Record<Rarity, number> = { common: 50, uncommon: 100, rare: 200, epic: 400, legendary: 800 };

const a = (
  group: AchievementGroup,
  metric: Metric,
  goal: number,
  id: string,
  name: string,
  rarity: Rarity,
  description: string,
): Achievement => ({ id, name, description, group, rarity, metric, goal, xp: XP[rarity] });

/** Ids are permanent: they are stored against users. Names and rewards can change freely. */
export const ACHIEVEMENTS: readonly Achievement[] = [
  a('workouts', 'workouts', 1, 'workouts-1', 'First mark', 'common', 'Complete your first workout.'),
  a('workouts', 'workouts', 10, 'workouts-10', 'Finding rhythm', 'common', 'Complete 10 workouts.'),
  a('workouts', 'workouts', 50, 'workouts-50', 'Part of the week', 'uncommon', 'Complete 50 workouts.'),
  a('workouts', 'workouts', 100, 'workouts-100', 'Centurion', 'rare', 'Complete 100 workouts.'),
  a(
    'workouts',
    'workouts',
    500,
    'workouts-500',
    'Perstare',
    'legendary',
    'Complete 500 workouts. The word means to persist.',
  ),

  a('consistency', 'streakWeeks', 1, 'streak-7d', 'Seven days', 'common', 'Meet your weekly target once.'),
  a(
    'consistency',
    'streakWeeks',
    5,
    'streak-30d',
    'Thirty days',
    'uncommon',
    'Meet your weekly target 5 weeks running.',
  ),
  a(
    'consistency',
    'streakWeeks',
    15,
    'streak-100d',
    'Hundred days',
    'rare',
    'Meet your weekly target 15 weeks running.',
  ),
  a(
    'consistency',
    'streakWeeks',
    26,
    'streak-26w',
    'Half a year',
    'epic',
    'Meet your weekly target 26 weeks running.',
  ),
  a(
    'consistency',
    'streakWeeks',
    52,
    'streak-52w',
    'Four seasons',
    'legendary',
    'Meet your weekly target 52 weeks running.',
  ),

  a('strength', 'records', 1, 'records-1', 'New ground', 'common', 'Beat a previous best.'),
  a('strength', 'records', 25, 'records-25', 'Moving up', 'uncommon', 'Set 25 personal records.'),
  a('strength', 'records', 100, 'records-100', 'Record keeper', 'rare', 'Set 100 personal records.'),
  a(
    'strength',
    'gainPct',
    10,
    'gain-10',
    'Ten percent',
    'common',
    'Raise your estimated max on any exercise by 10%.',
  ),
  a(
    'strength',
    'gainPct',
    25,
    'gain-25',
    'A quarter stronger',
    'uncommon',
    'Raise your estimated max on any exercise by 25%.',
  ),
  a(
    'strength',
    'gainPct',
    50,
    'gain-50',
    'Half as much again',
    'epic',
    'Raise your estimated max on any exercise by 50%.',
  ),

  a('volume', 'volumeKg', 10_000, 'volume-10t', 'Ten tonnes', 'common', 'Lift 10,000 kg in total.'),
  a('volume', 'volumeKg', 100_000, 'volume-100t', 'Hundred tonnes', 'uncommon', 'Lift 100,000 kg in total.'),
  a('volume', 'volumeKg', 500_000, 'volume-500t', 'Freight', 'rare', 'Lift 500,000 kg in total.'),
  a(
    'volume',
    'volumeKg',
    1_000_000,
    'volume-1000t',
    'Thousand tonnes',
    'epic',
    'Lift 1,000,000 kg in total.',
  ),
  a('volume', 'sets', 100, 'sets-100', 'Hundred sets', 'common', 'Complete 100 working sets.'),
  a('volume', 'sets', 1000, 'sets-1000', 'Thousand sets', 'uncommon', 'Complete 1,000 working sets.'),
  a('volume', 'sets', 5000, 'sets-5000', 'Five thousand sets', 'epic', 'Complete 5,000 working sets.'),
];

export const achievementById = new Map(ACHIEVEMENTS.map((x) => [x.id, x]));
