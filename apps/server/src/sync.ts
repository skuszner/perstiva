import {
  SETTINGS_ID,
  defaultSettings,
  evaluateProgression,
  exerciseSchema,
  restWeeksValid,
  routineSchema,
  settingsSchema,
  workoutSchema,
  type Change,
  type EntityMap,
  type RemoteChange,
  type SyncRequest,
  type SyncResponse,
  type Workout,
} from '@perstiva/core';
import { asUser, inSchema, type Db, type Sql } from './db';
import * as store from './store';

const PAGE = 300;
const SCHEMAS = {
  exercise: exerciseSchema,
  routine: routineSchema,
  workout: workoutSchema,
  settings: settingsSchema,
};
const isUuid = (s: string) => /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(s);

/** Returns the validated record, `null` for a deletion, or a reason it can't be accepted. */
function validate(c: Change): { data: EntityMap[Change['type']] | null } | { reason: string } {
  if (c.type === 'settings' ? c.id !== SETTINGS_ID : !isUuid(c.id)) return { reason: 'Invalid id' };
  if (c.data === null)
    return c.type === 'settings' ? { reason: 'Settings cannot be deleted' } : { data: null };
  const parsed = SCHEMAS[c.type].safeParse(c.data);
  if (!parsed.success) {
    const i = parsed.error.issues[0]!;
    return { reason: `${i.path.join('.') || c.type}: ${i.message}` };
  }
  const data = { ...parsed.data, updatedAt: c.updatedAt } as EntityMap[Change['type']];
  if ('id' in data && data.id !== c.id) return { reason: 'Id does not match its contents' };
  if ('restWeeks' in data && !restWeeksValid(data)) return { reason: 'Too many rest weeks close together' };
  if ('startedAt' in data) {
    const limit = Date.now() + 24 * 3_600_000;
    if (Date.parse(data.startedAt) > limit || Date.parse(data.completedAt ?? data.startedAt) > limit)
      return { reason: 'Workout is dated in the future' };
  }
  return { data };
}

/**
 * Decides whether an incoming edit should replace what's stored. An edit based on the latest
 * revision always applies. Otherwise two devices edited the same record and the newer edit wins,
 * except that a finished workout is never reopened or discarded by a device that hadn't heard it was finished.
 */
function incomingWins(meta: store.StoredMeta | null, c: Change): boolean {
  if (!meta || meta.rev === c.baseRev) return true;
  const reopens =
    !meta.deleted &&
    meta.status === 'completed' &&
    (c.data === null ? !c.finished : (c.data as Workout).status !== 'completed');
  return !reopens && c.updatedAt > meta.updatedAt;
}

/** Bad data in one record. Anything else (lost connection, bug) should fail the whole request. */
const isDataError = (e: unknown) => /^2[23]/.test(String((e as { code?: unknown }).code));

async function apply(sql: Sql, userId: string, changes: Change[], rev: number) {
  const rejected: SyncResponse['rejected'] = [];
  const lost: RemoteChange[] = [];
  let rescore = false;
  for (const c of changes) {
    const v = validate(c);
    if ('reason' in v) {
      rejected.push({ type: c.type, id: c.id, reason: v.reason });
      continue;
    }
    const meta = await store.getMeta(sql, userId, c.type, c.id);
    if (!incomingWins(meta, c)) {
      const winner = await store.loadOne(sql, userId, c.type, c.id);
      if (winner) lost.push(winner);
      continue;
    }
    await sql.query('savepoint one_change');
    try {
      if (v.data !== null) await store.save(sql, userId, c.type, v.data as never, rev);
      else if (meta && c.type !== 'settings') await store.remove(sql, userId, c.type, c.id, c.updatedAt, rev);
      await sql.query('release savepoint one_change');
    } catch (e) {
      if (!isDataError(e)) throw e;
      await sql.query('rollback to savepoint one_change');
      rejected.push({ type: c.type, id: c.id, reason: 'The server could not store this record' });
      continue;
    }
    if (c.type === 'settings' || (c.type === 'workout' && (v.data as Workout | null)?.status === 'completed'))
      rescore = true;
  }
  return { rejected, lost, rescore };
}

/**
 * Erases one user's training data and progression but keeps the account and preferences. Raising
 * the epoch tells their other devices to drop their copies rather than upload them again. XP can't
 * be deleted by the app role, so this runs as the owner.
 */
export const clearData = (db: Db, userId: string): Promise<void> =>
  inSchema(db, async (sql) => {
    await sql.query("select set_config('app.user_id', $1, true)", [userId]);
    const [state] = await sql.query<{ rev: number }>(
      `insert into sync_state (user_id, rev, epoch) values ($1, 1, 1)
     on conflict (user_id) do update set rev = sync_state.rev + 1, epoch = sync_state.epoch + 1 returning rev`,
      [userId],
    );
    for (const table of ['workouts', 'routines', 'exercises', 'xp_events', 'achievements'])
      await sql.query(`delete from ${table} where user_id = $1`, [userId]);
    await sql.query(
      `update user_settings set weekly_targets = '[]', rest_weeks = '[]', cycle = '[]', updated_at = now(), rev = $2 where user_id = $1`,
      [userId, state!.rev],
    );
  });

export const sync = (db: Db, userId: string, req: SyncRequest): Promise<SyncResponse> =>
  asUser(db, userId, async (sql) => {
    let rejected: SyncResponse['rejected'] = [];
    let lost: RemoteChange[] = [];
    let current: number;
    let epoch: number;
    // A device from before epochs existed sends none, but its cursor shows it has synced.
    const known = req.epoch ?? (req.cursor > 0 ? 0 : Infinity);
    const reset = (): SyncResponse => ({
      cursor: 0,
      epoch,
      reset: true,
      more: true,
      rejected: [],
      changes: [],
      xp: [],
      achievements: [],
    });

    if (req.changes.length) {
      // Taking this row's lock serialises one user's writers, so revisions commit in order.
      const [state] = await sql.query<{ rev: number; epoch: number }>(
        `insert into sync_state (user_id, rev) values ($1, 1) on conflict (user_id) do update set rev = sync_state.rev + 1 returning rev, epoch`,
        [userId],
      );
      ({ rev: current, epoch } = state!);
      if (known < epoch) return reset();
      const result = await apply(sql, userId, req.changes, current);
      ({ rejected, lost } = result);
      if (result.rescore) {
        const input = await store.loadProgressionInput(sql, userId);
        const earned = evaluateProgression({ ...input, settings: input.settings ?? defaultSettings() });
        await store.grant(sql, userId, earned.xp, earned.unlocks, current);
      }
    } else {
      const [state] = await sql.query<{ rev: number; epoch: number }>(
        'select rev, epoch from sync_state where user_id = $1',
        [userId],
      );
      ({ rev: current, epoch } = state ?? { rev: 0, epoch: 0 });
      if (known < epoch) return reset();
    }

    // A cursor from the future means this database was restored from a backup: start over.
    const after = req.cursor > current ? 0 : req.cursor;
    const [page] = await sql.query<{ rev: number }>(
      `select rev from (
       select rev from exercises where user_id = $1 and rev > $2 union all select rev from routines where user_id = $1 and rev > $2
       union all select rev from workouts where user_id = $1 and rev > $2) r order by rev offset $3 limit 1`,
      [userId, after, PAGE - 1],
    );
    const upTo = Math.min(page?.rev ?? current, current);
    const changes = await store.loadBetween(sql, userId, after, upTo);
    const seen = new Set(changes.map((c) => c.type + c.id));
    return {
      cursor: upTo,
      epoch,
      reset: false,
      more: upTo < current,
      rejected,
      changes: [...changes, ...lost.filter((c) => !seen.has(c.type + c.id))],
      xp: await store.loadXp(sql, userId, after, upTo),
      achievements: await store.loadUnlocks(sql, userId, after, upTo),
    };
  });
