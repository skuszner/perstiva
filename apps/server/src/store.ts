import type { EntityMap, EntityType, RemoteChange, Settings, Unlock, Workout, XpEvent } from '@perstiva/core';
import type { Sql } from './db';

/**
 * Maps each entity between its JSON shape and its tables. A routine or workout is saved whole:
 * its children are replaced together with it, so a half-applied edit can't exist.
 */

export interface StoredMeta {
  rev: number;
  updatedAt: string;
  deleted: boolean;
  status?: string;
}

const TABLE = { exercise: 'exercises', routine: 'routines', workout: 'workouts' } as const;
type Deletable = keyof typeof TABLE;

export async function getMeta(
  sql: Sql,
  userId: string,
  type: EntityType,
  id: string,
): Promise<StoredMeta | null> {
  const [row] =
    type === 'settings'
      ? await sql.query<StoredMeta>(
          `select rev, iso(updated_at) as "updatedAt", false as deleted from user_settings where user_id = $1`,
          [userId],
        )
      : await sql.query<StoredMeta>(
          `select rev, iso(updated_at) as "updatedAt", deleted_at is not null as deleted ${type === 'workout' ? ', status' : ''}
       from ${TABLE[type]} where user_id = $1 and id = $2`,
          [userId, id],
        );
  return row ?? null;
}

const upserts: {
  [K in EntityType]: (sql: Sql, userId: string, data: EntityMap[K], rev: number) => Promise<void>;
} = {
  async settings(sql, userId, d, rev) {
    await sql.query(
      `insert into user_settings (user_id, unit, default_rest_seconds, auto_rest, weekly_targets, rest_weeks, updated_at, rev, cycle)
       values ($1, $2, $3, $4, $5::jsonb, $6::jsonb, $7, $8, $9::jsonb)
       on conflict (user_id) do update set unit = excluded.unit, default_rest_seconds = excluded.default_rest_seconds,
         auto_rest = excluded.auto_rest, weekly_targets = excluded.weekly_targets, rest_weeks = excluded.rest_weeks,
         updated_at = excluded.updated_at, rev = excluded.rev, cycle = excluded.cycle`,
      [
        userId,
        d.unit,
        d.defaultRestSec,
        d.autoRest,
        JSON.stringify(d.weeklyTargets),
        JSON.stringify(d.restWeeks),
        d.updatedAt,
        rev,
        JSON.stringify(d.cycle),
      ],
    );
  },

  async exercise(sql, userId, d, rev) {
    await sql.query(
      `insert into exercises (user_id, id, name, description, muscle_group, secondary_muscles, equipment, category, tracking, image_url, created_at, updated_at, rev)
       values ($1, $2, $3, $4, $5, $6::jsonb, $7, $8, $9, $10, $11, $12, $13)
       on conflict (user_id, id) do update set name = excluded.name, description = excluded.description,
         muscle_group = excluded.muscle_group, secondary_muscles = excluded.secondary_muscles, equipment = excluded.equipment,
         category = excluded.category, tracking = excluded.tracking, image_url = excluded.image_url,
         updated_at = excluded.updated_at, deleted_at = null, rev = excluded.rev`,
      [
        userId,
        d.id,
        d.name,
        d.description,
        d.muscle,
        JSON.stringify(d.secondary),
        d.equipment,
        d.category,
        d.tracking,
        d.imageUrl,
        d.createdAt,
        d.updatedAt,
        rev,
      ],
    );
  },

  async routine(sql, userId, d, rev) {
    await sql.query(
      `insert into routines (user_id, id, name, description, days, created_at, updated_at, rev)
       values ($1, $2, $3, $4, $5::jsonb, $6, $7, $8)
       on conflict (user_id, id) do update set name = excluded.name, description = excluded.description, days = excluded.days,
         updated_at = excluded.updated_at, deleted_at = null, rev = excluded.rev`,
      [userId, d.id, d.name, d.description, JSON.stringify(d.days), d.createdAt, d.updatedAt, rev],
    );
    await sql.query('delete from routine_exercises where user_id = $1 and routine_id = $2', [userId, d.id]);
    await sql.query(
      `insert into routine_exercises (user_id, routine_id, id, exercise_id, position, target_sets, reps_min, reps_max, rest_seconds)
       select $1, $2, (e->>'id')::uuid, (e->>'exerciseId')::uuid, n, (e->>'targetSets')::int, (e->>'repsMin')::int, (e->>'repsMax')::int, (e->>'restSec')::int
       from jsonb_array_elements($3::jsonb) with ordinality as t(e, n)`,
      [userId, d.id, JSON.stringify(d.exercises)],
    );
  },

  async workout(sql, userId, d, rev) {
    await sql.query(
      `insert into workouts (user_id, id, routine_id, name, status, started_at, completed_at, local_date, paused_at, paused_ms, duration_seconds, notes, updated_at, rev)
       values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14)
       on conflict (user_id, id) do update set routine_id = excluded.routine_id, name = excluded.name, status = excluded.status,
         started_at = excluded.started_at, completed_at = excluded.completed_at, local_date = excluded.local_date,
         paused_at = excluded.paused_at, paused_ms = excluded.paused_ms, duration_seconds = excluded.duration_seconds,
         notes = excluded.notes, updated_at = excluded.updated_at, deleted_at = null, rev = excluded.rev`,
      [
        userId,
        d.id,
        d.routineId,
        d.name,
        d.status,
        d.startedAt,
        d.completedAt,
        d.localDate,
        d.pausedAt,
        d.pausedMs,
        d.durationSec,
        d.notes,
        d.updatedAt,
        rev,
      ],
    );
    await sql.query('delete from workout_exercises where user_id = $1 and workout_id = $2', [userId, d.id]);
    const doc = JSON.stringify(d.exercises);
    await sql.query(
      `insert into workout_exercises (user_id, workout_id, id, exercise_id, exercise_name, muscle_group, secondary_muscles, equipment, tracking, position, notes, rest_seconds, reps_min, reps_max)
       select $1, $2, (e->>'id')::uuid, (e->>'exerciseId')::uuid, e->>'name', e->>'muscle', e->'secondary', e->>'equipment', e->>'tracking',
              n, e->>'notes', (e->>'restSec')::int, (e->>'repsMin')::int, (e->>'repsMax')::int
       from jsonb_array_elements($3::jsonb) with ordinality as t(e, n)`,
      [userId, d.id, doc],
    );
    await sql.query(
      `insert into workout_sets (user_id, workout_id, workout_exercise_id, id, position, set_type, weight_kg, reps, completed, completed_at)
       select $1, $2, (e->>'id')::uuid, (s->>'id')::uuid, n, s->>'type', (s->>'weightKg')::numeric, (s->>'reps')::int, (s->>'done')::boolean, (s->>'doneAt')::timestamptz
       from jsonb_array_elements($3::jsonb) as t(e), jsonb_array_elements(e->'sets') with ordinality as u(s, n)`,
      [userId, d.id, doc],
    );
  },
};

export const save = <K extends EntityType>(
  sql: Sql,
  userId: string,
  type: K,
  data: EntityMap[K],
  rev: number,
): Promise<void> => upserts[type](sql, userId, data, rev);

/** Leaves a tombstone so other devices learn about the deletion. */
export async function remove(
  sql: Sql,
  userId: string,
  type: Deletable,
  id: string,
  updatedAt: string,
  rev: number,
): Promise<void> {
  await sql.query(
    `update ${TABLE[type]} set deleted_at = now(), updated_at = $3, rev = $4 where user_id = $1 and id = $2`,
    [userId, id, updatedAt, rev],
  );
  if (type === 'routine')
    await sql.query('delete from routine_exercises where user_id = $1 and routine_id = $2', [userId, id]);
  if (type === 'workout')
    await sql.query('delete from workout_exercises where user_id = $1 and workout_id = $2', [userId, id]);
}

const SELECT: Record<EntityType, string> = {
  settings: `select 'settings' as id, t.rev, jsonb_build_object('unit', unit, 'defaultRestSec', default_rest_seconds, 'autoRest', auto_rest,
      'weeklyTargets', weekly_targets, 'restWeeks', rest_weeks, 'cycle', cycle, 'updatedAt', iso(updated_at)) as data
    from user_settings t where t.user_id = $1`,
  exercise: `select t.id, t.rev, case when deleted_at is null then jsonb_build_object('id', id, 'name', name, 'description', description,
      'muscle', muscle_group, 'secondary', secondary_muscles, 'equipment', equipment, 'category', category, 'tracking', tracking,
      'imageUrl', image_url, 'createdAt', iso(created_at), 'updatedAt', iso(updated_at)) end as data
    from exercises t where t.user_id = $1`,
  routine: `select t.id, t.rev, case when deleted_at is null then jsonb_build_object('id', id, 'name', name, 'description', description, 'days', days,
      'createdAt', iso(created_at), 'updatedAt', iso(updated_at), 'exercises', coalesce((
        select jsonb_agg(jsonb_build_object('id', e.id, 'exerciseId', exercise_id, 'targetSets', target_sets, 'repsMin', reps_min, 'repsMax', reps_max, 'restSec', rest_seconds) order by position)
        from routine_exercises e where e.user_id = t.user_id and e.routine_id = t.id), '[]')) end as data
    from routines t where t.user_id = $1`,
  workout: `select t.id, t.rev, case when deleted_at is null then jsonb_build_object('id', id, 'routineId', routine_id, 'name', name, 'status', status,
      'startedAt', iso(started_at), 'completedAt', iso(completed_at), 'localDate', local_date::text, 'pausedAt', iso(paused_at), 'pausedMs', paused_ms,
      'durationSec', duration_seconds, 'notes', notes, 'updatedAt', iso(updated_at), 'exercises', coalesce((
        select jsonb_agg(jsonb_build_object('id', e.id, 'exerciseId', exercise_id, 'name', exercise_name, 'muscle', muscle_group, 'secondary', secondary_muscles,
          'equipment', equipment, 'tracking', tracking, 'notes', e.notes, 'restSec', rest_seconds, 'repsMin', reps_min, 'repsMax', reps_max, 'sets', coalesce((
            select jsonb_agg(jsonb_build_object('id', s.id, 'type', set_type, 'weightKg', trim_scale(weight_kg), 'reps', reps, 'done', completed, 'doneAt', iso(s.completed_at)) order by s.position)
            from workout_sets s where s.user_id = e.user_id and s.workout_id = e.workout_id and s.workout_exercise_id = e.id), '[]')) order by e.position)
        from workout_exercises e where e.user_id = t.user_id and e.workout_id = t.id), '[]')) end as data
    from workouts t where t.user_id = $1`,
};

type Row = { id: string; rev: number; data: unknown };

export async function loadOne(
  sql: Sql,
  userId: string,
  type: EntityType,
  id: string,
): Promise<RemoteChange | null> {
  const rows =
    type === 'settings'
      ? await sql.query<Row>(SELECT.settings, [userId])
      : await sql.query<Row>(`${SELECT[type]} and t.id = $2`, [userId, id]);
  return rows[0] ? { type, ...rows[0] } : null;
}

export async function loadBetween(
  sql: Sql,
  userId: string,
  after: number,
  upTo: number,
): Promise<RemoteChange[]> {
  const out: RemoteChange[] = [];
  for (const type of ['settings', 'exercise', 'routine', 'workout'] as const) {
    const rows = await sql.query<Row>(`${SELECT[type]} and t.rev > $2 and t.rev <= $3`, [
      userId,
      after,
      upTo,
    ]);
    out.push(...rows.map((r) => ({ type, ...r })));
  }
  return out;
}

export async function loadProgressionInput(sql: Sql, userId: string) {
  const workouts = await sql.query<Row>(`${SELECT.workout} and status = 'completed' and deleted_at is null`, [
    userId,
  ]);
  const [settings] = await sql.query<Row>(SELECT.settings, [userId]);
  return {
    workouts: workouts.map((r) => r.data as Workout),
    settings: settings?.data as Settings | undefined,
    xp: await sql.query<{ key: string; at: string }>(
      'select key, iso(at) as at from xp_events where user_id = $1',
      [userId],
    ),
    unlocks: await sql.query<{ id: string }>('select id from achievements where user_id = $1', [userId]),
  };
}

export async function grant(
  sql: Sql,
  userId: string,
  xp: XpEvent[],
  unlocks: Unlock[],
  rev: number,
): Promise<void> {
  if (xp.length)
    await sql.query(
      `insert into xp_events (user_id, key, kind, amount, label, day, at, rev)
     select $1, e->>'key', e->>'kind', (e->>'amount')::int, e->>'label', (e->>'day')::date, (e->>'at')::timestamptz, $3
     from jsonb_array_elements($2::jsonb) as t(e) on conflict do nothing`,
      [userId, JSON.stringify(xp), rev],
    );
  if (unlocks.length)
    await sql.query(
      `insert into achievements (user_id, id, at, rev) select $1, e->>'id', (e->>'at')::timestamptz, $3
     from jsonb_array_elements($2::jsonb) as t(e) on conflict do nothing`,
      [userId, JSON.stringify(unlocks), rev],
    );
}

export const loadXp = (sql: Sql, userId: string, after: number, upTo: number) =>
  sql.query<XpEvent>(
    `select key, kind, amount, label, day::text as day, iso(at) as at from xp_events where user_id = $1 and rev > $2 and rev <= $3 order by at`,
    [userId, after, upTo],
  );
export const loadUnlocks = (sql: Sql, userId: string, after: number, upTo: number) =>
  sql.query<Unlock>(
    `select id, iso(at) as at from achievements where user_id = $1 and rev > $2 and rev <= $3 order by at`,
    [userId, after, upTo],
  );
