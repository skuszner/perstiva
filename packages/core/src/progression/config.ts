/** Every tunable number in the progression system lives here. */
export const PROGRESSION = {
  xp: {
    /** Kept small next to the sets, so a token one-set workout is worth little. */
    workoutBase: 40,
    perSet: 6,
    /** Sets beyond this earn nothing extra, so there is no reward for marathon sessions. */
    maxRewardedSets: 15,
    record: 25,
    maxRecordsPerDay: 3,
    weeklyTargetMet: 50,
    /** One rewarded session a day and six a week: extra training never pays. */
    maxRewardedDaysPerWeek: 6,
  },
  /** XP to go from level n to n+1 is `first + step * (n - 1)`. */
  levels: { first: 200, step: 50 },
  rank: {
    /**
     * Points needed for each rank: three steps per tier from Bronze III to Diamond I, then Master on
     * its own. At three days a week, Gold takes a few months and Master about two and a half years.
     */
    thresholds: [
      0, 400, 1000, 1800, 3000, 4600, 6600, 9000, 12000, 15500, 20500, 26500, 34000, 43500, 54000, 66000,
    ],
    /** Lapsed weeks in a row before rank starts to slip. */
    graceWeeks: 1,
    /** Share of rank points lost for a week with no training; partial weeks lose proportionally less. */
    weeklyDecay: 0.04,
    /** Rank points never fall below this share of their peak. */
    floor: 0.5,
  },
  rest: { maxWeeks: 2, windowWeeks: 8 },
} as const;
