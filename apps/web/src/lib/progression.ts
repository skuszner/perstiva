import {
  SETTINGS_ID,
  computeStanding,
  evaluateProgression,
  localDay,
  type Standing,
  type Unlock,
  type XpEvent,
} from '@perstiva/core';
import { settingsOf, type PerstivaDb } from './db';

export interface Rewards {
  xp: XpEvent[];
  unlocks: Unlock[];
  before: Standing;
  after: Standing;
}

/**
 * Grants anything newly earned. Guests keep the result as is; for accounts it is shown straight
 * away but stays provisional until the server has worked out the same thing for itself.
 */
export const settleProgression = (db: PerstivaDb): Promise<Rewards> =>
  db.transaction('rw', db.workouts, db.settings, db.xp, db.unlocks, async () => {
    const workouts = await db.workouts.where('status').equals('completed').toArray();
    const settings = settingsOf(await db.settings.get(SETTINGS_ID));
    const xp = await db.xp.toArray();
    const unlocks = await db.unlocks.toArray();
    const earned = evaluateProgression({ workouts, settings, xp, unlocks });
    await db.xp.bulkPut(earned.xp.map((x) => ({ ...x, confirmed: db.isGuest })));
    await db.unlocks.bulkPut(earned.unlocks.map((x) => ({ ...x, confirmed: db.isGuest })));
    const today = localDay();
    return {
      xp: earned.xp,
      unlocks: earned.unlocks,
      before: computeStanding(workouts, settings, xp, today),
      after: computeStanding(workouts, settings, [...xp, ...earned.xp], today),
    };
  });
