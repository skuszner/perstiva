import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  CATALOG,
  SETTINGS_ID,
  addDays,
  catalogId,
  defaultSettings,
  newId,
  workoutSchema,
  type Change,
  type Routine,
  type SyncResponse,
  type Workout,
} from '@perstiva/core';
import { week, workout } from '../../../packages/core/test/helpers';
import { createApp, type Claims } from '../src/app';
import { asUser, type Db } from '../src/db';
import { testDb } from './db';

let db: Db;
let app: ReturnType<typeof createApp>;
const now = () => Date.now() / 1000;
const users: string[] = [];

beforeAll(async () => {
  db = await testDb();
  // Supabase's signature check is exercised by the browser tests; here a token is just its claims.
  app = createApp({
    db,
    verify: async (t) => {
      try {
        return JSON.parse(atob(t)) as Claims;
      } catch {
        return null;
      }
    },
  });
});
afterAll(() => db.query('delete from auth.users where id = any($1::uuid[])', [users]));

async function post<T = any>(
  path: string,
  body: unknown,
  token?: string,
): Promise<{ status: number; body: T }> {
  const res = await app.request('/api' + path, {
    method: 'POST',
    body: JSON.stringify(body),
    headers: { 'content-type': 'application/json', ...(token && { authorization: `Bearer ${token}` }) },
  });
  return { status: res.status, body: (await res.json()) as T };
}
/** A signed-in user, whose password was typed `age` seconds ago. */
const signIn = async (id: string, age = 0, method = 'password') => {
  const session_id = newId();
  await db.query('insert into auth.sessions (id, user_id) values ($1, $2)', [session_id, id]);
  return btoa(
    JSON.stringify({ sub: id, session_id, amr: [{ method, timestamp: now() - age }] } satisfies Claims),
  );
};
const register = async () => {
  const id = newId();
  users.push(id);
  await db.query('insert into auth.users (id) values ($1)', [id]);
  return { id, token: await signIn(id) };
};
const put = (
  type: Change['type'],
  data: any,
  baseRev: number | null = null,
  updatedAt = data.updatedAt,
): Change => ({ type, id: data.id ?? SETTINGS_ID, baseRev, updatedAt, data });
const sync = async (token: string, changes: Change[] = [], cursor = 0) =>
  (await post<SyncResponse>('/sync', { cursor, changes }, token)).body;
const routine = (): Routine => ({
  id: newId(),
  name: 'Push',
  description: 'x',
  days: [0, 3],
  createdAt: '2026-01-01T00:00:00.000Z',
  updatedAt: '2026-01-01T00:00:00.000Z',
  exercises: ['bench-press', 'dip'].map((s) => ({
    id: newId(),
    exerciseId: catalogId(s),
    targetSets: 3,
    repsMin: 5,
    repsMax: 8,
    restSec: null,
  })),
});

describe('accounts', () => {
  it('turns away missing, unreadable and signed-out tokens', async () => {
    const [u, other] = [await register(), await register()];
    const empty = { cursor: 0, changes: [] };
    expect((await post('/sync', empty)).status).toBe(401);
    expect((await post('/sync', empty, 'nonsense')).status).toBe(401);
    expect((await post('/sync', empty, u.token)).status).toBe(200);
    // Someone else's session id doesn't help, and neither does a token from a session that has ended.
    const { session_id } = JSON.parse(atob(other.token)) as Claims;
    expect((await post('/sync', empty, btoa(JSON.stringify({ sub: u.id, session_id })))).status).toBe(401);
    await db.query('delete from auth.sessions where user_id = $1', [u.id]);
    expect((await post('/sync', empty, u.token)).body).toMatchObject({ error: { code: 'signed_out' } });
  });
  it('deletes an account and everything in it', async () => {
    const u = await register();
    await sync(u.token, [put('workout', workout('2026-01-05', { dip: [[0, 5]] }))]);
    expect((await post('/delete', {}, u.token)).status).toBe(200);
    for (const t of [
      'auth.users where id',
      'perstiva.workouts where user_id',
      'perstiva.workout_sets where user_id',
      'perstiva.xp_events where user_id',
    ])
      expect(await db.query(`select 1 from ${t} = $1`, [u.id])).toEqual([]);
    expect((await post('/sync', { cursor: 0, changes: [] }, u.token)).status).toBe(401);
  });
  it('wants the password again before erasing anything', async () => {
    const u = await register();
    const stale = [await signIn(u.id, 3600), await signIn(u.id, 0, 'otp')];
    for (const token of stale)
      for (const path of ['/clear', '/delete'])
        expect((await post(path, {}, token)).body).toMatchObject({ error: { code: 'password_needed' } });
    expect((await post('/sync', { cursor: 0, changes: [] }, stale[0])).status).toBe(200);
  });
});

describe('sync', () => {
  it('returns every record exactly as it was sent', async () => {
    const u = await register();
    const ex = {
      ...CATALOG[0]!,
      id: newId(),
      name: 'Müller’s “press” 💪',
      secondary: [...CATALOG[0]!.secondary],
      imageUrl: 'https://example.com/a.png',
    };
    const r = routine();
    const w: Workout = {
      ...workout('2026-01-05', {
        'bench-press': [
          [61.235, 5],
          [null, 3, { done: false, doneAt: null }],
        ],
        dip: [],
      }),
      routineId: r.id,
      notes: 'line\nbreak',
      pausedMs: 1234,
    };
    const s = {
      ...defaultSettings(),
      unit: 'lb' as const,
      cycle: [r.id, null],
      weeklyTargets: [{ from: '2026-01-05', target: 3 }],
      updatedAt: '2026-01-01T00:00:00.000Z',
    };
    await sync(u.token, [put('exercise', ex), put('routine', r), put('workout', w), put('settings', s)]);
    const got = new Map((await sync(u.token)).changes.map((c) => [c.type, c.data]));
    expect(got.get('exercise')).toEqual(ex);
    expect(got.get('routine')).toEqual(r);
    expect(got.get('workout')).toEqual(w);
    expect(got.get('settings')).toEqual(s);
    expect(workoutSchema.safeParse(got.get('workout')).success).toBe(true);
  });
  it('sends only what changed since the cursor, including deletions', async () => {
    const u = await register();
    const [a, b] = [routine(), routine()];
    const one = await sync(u.token, [put('routine', a), put('routine', b)]);
    expect((await sync(u.token, [], one.cursor)).changes).toEqual([]);
    const rev = one.changes[0]!.rev;
    await sync(u.token, [{ ...put('routine', a, rev, '2026-02-01T00:00:00.000Z'), data: null }], one.cursor);
    expect((await sync(u.token, [], one.cursor)).changes).toEqual([
      expect.objectContaining({ id: a.id, data: null }),
    ]);
  });
  it('survives a retry of the same request', async () => {
    const u = await register();
    const w = put('workout', workout('2026-01-05', { 'bench-press': [[60, 5]] }));
    const first = await sync(u.token, [w]);
    const again = await sync(u.token, [w]);
    expect(again.changes.filter((c) => c.type === 'workout')).toHaveLength(1);
    expect(again.xp).toEqual(first.xp);
  });
  it('resolves conflicting edits in favour of the newer, and tells the loser', async () => {
    const u = await register();
    const r = routine();
    const rev1 = (await sync(u.token, [put('routine', r)])).changes[0]!.rev;
    await sync(u.token, [
      put('routine', { ...r, name: 'Phone', updatedAt: '2026-01-03T00:00:00.000Z' }, rev1),
    ]);
    const lost = await sync(
      u.token,
      [put('routine', { ...r, name: 'Old laptop', updatedAt: '2026-01-02T00:00:00.000Z' }, rev1)],
      99,
    );
    expect(lost.changes[0]).toMatchObject({ data: { name: 'Phone' } });
    await sync(u.token, [
      put('routine', { ...r, name: 'Newest', updatedAt: '2026-01-04T00:00:00.000Z' }, rev1),
    ]);
    expect((await sync(u.token)).changes[0]).toMatchObject({ data: { name: 'Newest' } });
  });
  it('accepts an edit based on the latest version even if that device’s clock is slow', async () => {
    const u = await register();
    const r = { ...routine(), updatedAt: '2026-05-01T00:00:00.000Z' };
    const { rev } = (await sync(u.token, [put('routine', r)])).changes[0]!;
    await sync(u.token, [
      put('routine', { ...r, name: 'Edited', updatedAt: '2026-04-01T00:00:00.000Z' }, rev),
    ]);
    expect((await sync(u.token)).changes[0]).toMatchObject({ data: { name: 'Edited' } });
  });
  it('never lets a stale device reopen a finished workout', async () => {
    const u = await register();
    const w = workout('2026-01-05', { 'bench-press': [[60, 5]] });
    await sync(u.token, [put('workout', w)]);
    const stale = {
      ...w,
      status: 'active',
      completedAt: null,
      durationSec: null,
      updatedAt: '2026-03-01T00:00:00.000Z',
    };
    await sync(u.token, [put('workout', stale)]);
    expect((await sync(u.token)).changes[0]).toMatchObject({ data: { status: 'completed' } });
  });
  it('deletes a finished workout on purpose, but not because a device is out of date', async () => {
    const u = await register();
    const w = workout('2026-01-05', { 'bench-press': [[60, 5]] });
    await sync(u.token, [put('workout', w)]);
    const gone = {
      type: 'workout',
      id: w.id,
      baseRev: null,
      updatedAt: '2026-03-01T00:00:00.000Z',
      data: null,
    } as const;
    await sync(u.token, [gone]);
    expect((await sync(u.token)).changes[0]!.data).not.toBeNull();
    // The upload was still under way, so this device never learned its revision.
    await sync(u.token, [{ ...gone, finished: true }]);
    expect((await sync(u.token)).changes[0]!.data).toBeNull();
  });
  it('does not pay again for a workout moved to the day before', async () => {
    const u = await register();
    const w = workout('2026-01-06', { 'bench-press': [[60, 5]] });
    const first = await sync(u.token, [put('workout', w)]);
    expect(first.xp.some((x) => x.kind === 'workout')).toBe(true);
    const moved = { ...w, localDate: '2026-01-05', updatedAt: '2026-03-01T00:00:00.000Z' };
    const res = await sync(u.token, [put('workout', moved, first.changes[0]!.rev)], first.cursor);
    expect(res.changes[0]).toMatchObject({ data: { localDate: '2026-01-05' } });
    expect(res.xp).toEqual([]);
  });
  it('rejects a bad record without losing the good ones beside it', async () => {
    const u = await register();
    const good = workout('2026-01-05', { 'bench-press': [[60, 5]] });
    const heavy = workout('2026-01-06', { 'bench-press': [[99999, 5]] });
    const future = workout(addDays(new Date().toISOString().slice(0, 10), 5), { dip: [[0, 5]] });
    const dup = workout('2026-01-07', {
      dip: [
        [0, 5],
        [0, 5],
      ],
    });
    dup.exercises[0]!.sets[1]!.id = dup.exercises[0]!.sets[0]!.id;
    const nul = { ...workout('2026-01-08', { dip: [[0, 5]] }), notes: 'a\u0000b' };
    const res = await sync(
      u.token,
      [heavy, future, dup, nul, good].map((w) => put('workout', w)),
    );
    expect(res.rejected.map((r) => r.id)).toEqual([heavy.id, future.id, dup.id, nul.id]);
    expect(res.changes.map((c) => c.id)).toEqual([good.id]);
  });
  it('pages through a long history without gaps', async () => {
    const u = await register();
    const ws = Array.from({ length: 450 }, (_, i) => workout(addDays('2024-01-01', i), { dip: [[0, 5]] }));
    for (let i = 0; i < ws.length; i += 90)
      await sync(
        u.token,
        ws.slice(i, i + 90).map((w) => put('workout', w)),
      );
    const seen = new Set<string>();
    let cursor = 0,
      more = true,
      pages = 0;
    while (more) {
      const r = await sync(u.token, [], cursor);
      r.changes.forEach((c) => seen.add(c.id));
      ({ cursor, more } = r);
      pages++;
    }
    expect(pages).toBe(2);
    expect(seen.size).toBe(450);
  });
});

describe('clearing data', () => {
  const w = workout('2026-01-05', { 'bench-press': [[60, 5]] });
  const settings = {
    ...defaultSettings(),
    unit: 'lb' as const,
    weeklyTargets: [{ from: '2026-01-05', target: 3 }],
    updatedAt: '2026-01-01T00:00:00.000Z',
  };
  const seeded = async () => {
    const u = await register();
    const first = await sync(u.token, [
      put('settings', settings),
      put('routine', routine()),
      put('workout', w),
    ]);
    expect(first).toMatchObject({ epoch: 0, reset: false });
    expect(first.xp.length).toBeGreaterThan(0);
    return { ...u, first };
  };
  const clear = (token: string) => post('/clear', {}, token);

  it('erases everything but the account and preferences', async () => {
    const [u, other] = [await seeded(), await seeded()];
    expect((await sync(u.token)).changes).toHaveLength(3);
    expect((await clear(u.token)).status).toBe(200);
    const after = await sync(u.token);
    expect(after).toMatchObject({ epoch: 1, reset: false, xp: [], achievements: [] });
    expect(after.changes).toEqual([
      expect.objectContaining({
        type: 'settings',
        data: expect.objectContaining({ unit: 'lb', weeklyTargets: [], cycle: [] }),
      }),
    ]);
    for (const t of [
      'workouts',
      'workout_exercises',
      'workout_sets',
      'routines',
      'routine_exercises',
      'xp_events',
      'achievements',
    ])
      expect(await db.query(`select 1 from perstiva.${t} where user_id = $1`, [u.id])).toEqual([]);
    expect(await db.query('select id from auth.users where id = $1', [u.id])).toHaveLength(1);
    expect(await sync(other.token)).toMatchObject({ epoch: 0, changes: { length: 3 } });
  });
  it('makes other devices drop their copy instead of bringing it back', async () => {
    const u = await seeded();
    await clear(u.token);
    const send = async (epoch: number | undefined, changes: Change[]) =>
      (await post<SyncResponse>('/sync', { cursor: u.first.cursor, epoch, changes }, u.token)).body;
    for (const epoch of [0, undefined]) {
      expect(
        await send(epoch, [put('workout', w, u.first.cursor, '2027-01-01T00:00:00.000Z')]),
      ).toMatchObject({ reset: true, epoch: 1, cursor: 0, changes: [] });
      expect(await send(epoch, [])).toMatchObject({ reset: true, epoch: 1 });
    }
    expect((await sync(u.token)).changes.filter((c) => c.type === 'workout')).toEqual([]);
  });
  it('lets the same training be added and rewarded again', async () => {
    const u = await seeded();
    await clear(u.token);
    const again = await sync(u.token, [put('workout', w)]);
    expect(again.changes.some((c) => c.id === w.id)).toBe(true);
    expect(again.xp.length).toBeGreaterThan(0);
  });
});

describe('isolation', () => {
  it('keeps users apart even when they use the same ids', async () => {
    const [a, b] = [await register(), await register()];
    const w = workout('2026-01-05', { 'bench-press': [[60, 5]] });
    await sync(a.token, [put('workout', { ...w, notes: 'private' })]);
    expect((await sync(b.token)).changes).toEqual([]);
    await sync(b.token, [put('workout', { ...w, notes: 'other' })]);
    await sync(b.token, [{ ...put('workout', w, null, '2027-01-01T00:00:00.000Z'), data: null }]);
    expect((await sync(a.token)).changes[0]).toMatchObject({ data: { notes: 'private' } });
  });
  it('enforces it in the database, not just in queries', async () => {
    const [a, b] = [await register(), await register()];
    await sync(a.token, [put('workout', workout('2026-01-05', { dip: [[0, 5]] }))]);
    const count = (id: string) =>
      asUser(db, id, async (sql) => (await sql.query('select user_id from workouts')).length);
    expect(await count(a.id)).toBe(1);
    expect(await count(b.id)).toBe(0);
    await expect(
      asUser(db, b.id, (sql) =>
        sql.query('update sync_state set rev = 5 where user_id = $1 returning 1', [a.id]),
      ),
    ).resolves.toEqual([]);
    await expect(
      asUser(db, b.id, (sql) => sql.query('insert into sync_state values ($1, 1)', [newId()])),
    ).rejects.toThrow(/row-level security/);
    await expect(asUser(db, b.id, (sql) => sql.query('select * from auth.users'))).rejects.toThrow(
      /permission denied/,
    );
    await expect(asUser(db, a.id, (sql) => sql.query('delete from xp_events'))).rejects.toThrow(
      /permission denied/,
    );
  });
});

describe('progression', () => {
  it('is calculated by the server and paid once', async () => {
    const u = await register();
    const s = {
      ...defaultSettings(),
      weeklyTargets: [{ from: '2026-01-05', target: 2 }],
      updatedAt: '2026-01-01T00:00:00.000Z',
    };
    const res = await sync(u.token, [
      put('settings', s),
      ...week('2026-01-05', 2).map((w) => put('workout', w)),
    ]);
    expect(res.xp.map((x) => x.key)).toEqual(
      expect.arrayContaining([
        'day:2026-01-05:2026-01-05',
        'week:2026-01-05',
        'ach:workouts-1',
        'ach:streak-7d',
      ]),
    );
    expect(res.achievements.map((x) => x.id)).toContain('workouts-1');
    const w = res.changes.find((c) => c.type === 'workout')!;
    await sync(u.token, [
      { type: 'workout', id: w.id, baseRev: w.rev, updatedAt: '2026-02-01T00:00:00.000Z', data: null },
    ]);
    const after = await sync(u.token);
    expect(after.xp).toEqual(res.xp);
    expect(after.changes.filter((c) => c.type === 'workout' && c.data)).toHaveLength(1);
  });
  it('gives nothing for a workout still in progress', async () => {
    const u = await register();
    const w = workout(
      '2026-01-05',
      { dip: [[0, 5]] },
      { status: 'active', completedAt: null, durationSec: null },
    );
    expect((await sync(u.token, [put('workout', w)])).xp).toEqual([]);
  });
});
