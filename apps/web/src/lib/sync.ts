import type { Change, Settings, SyncResponse, Workout } from '@perstiva/core';
import { api, RequestError } from './api';
import { tableFor, wipe, type OutboxEntry, type PerstivaDb } from './db';
import { session, setSession } from './session';
import { createStore } from './store';

export type SyncState = 'idle' | 'syncing' | 'offline' | 'error' | 'signed-out';
export const syncStatus = createStore<{ state: SyncState; at: number | null; message?: string }>({
  state: 'idle',
  at: null,
});

const BATCH = 100;
/** Only for changes made elsewhere while this device sits open; its own edits sync at once, and so does coming back to the app. */
const POLL_MS = 5 * 60_000;
const ORDER = { settings: 0, exercise: 1, routine: 2, workout: 3 };

/** Oldest workouts go first: the server awards records and streaks in the order it learns about them. */
async function nextBatch(db: PerstivaDb): Promise<{ sent: OutboxEntry[]; changes: Change[] }> {
  const entries = (await db.outbox.toArray()).filter((e) => !e.error);
  const rows = await Promise.all(
    entries.map(async (entry) => ({
      entry,
      record: entry.deleted
        ? undefined
        : ((await tableFor(db, entry.type).get(entry.id)) as (Workout | Settings) | undefined),
    })),
  );
  const when = (r: (typeof rows)[number]) =>
    (r.record && 'completedAt' in r.record ? r.record.completedAt : null) ?? r.entry.updatedAt;
  const batch = rows
    .filter((r) => r.entry.deleted || r.record)
    .sort((a, b) => ORDER[a.entry.type] - ORDER[b.entry.type] || when(a).localeCompare(when(b)))
    .slice(0, BATCH);
  return {
    sent: batch.map((r) => r.entry),
    changes: batch.map(({ entry: e, record }) => ({
      type: e.type,
      id: e.id,
      baseRev: e.baseRev,
      updatedAt: e.updatedAt,
      data: record ?? null,
      ...(e.finished && { finished: true }),
    })),
  };
}

async function applyResponse(db: PerstivaDb, sent: OutboxEntry[], res: SyncResponse): Promise<void> {
  await db.transaction(
    'rw',
    [db.exercises, db.routines, db.workouts, db.settings, db.xp, db.unlocks, db.outbox, db.meta],
    async () => {
      if (res.reset) await wipe(db);
      await db.meta.put({ key: 'epoch', value: res.epoch });
      if (res.reset) return;
      const rejected = new Map(res.rejected.map((r) => [`${r.type}:${r.id}`, r.reason]));
      for (const e of sent) {
        if ((await db.outbox.get(e.key))?.token !== e.token) continue; // edited again while in flight
        const error = rejected.get(e.key);
        if (error) await db.outbox.update(e.key, { error });
        else await db.outbox.delete(e.key);
      }
      for (const c of res.changes) {
        if (await db.outbox.get(`${c.type}:${c.id}`)) continue; // our newer edit goes up next and is resolved there
        const table = tableFor(db, c.type);
        if (c.data === null) await table.delete(c.id);
        else await table.put({ ...(c.data as object), id: c.id, _rev: c.rev } as never);
      }
      await db.xp.bulkPut(res.xp.map((x) => ({ ...x, confirmed: true })));
      await db.unlocks.bulkPut(res.achievements.map((x) => ({ ...x, confirmed: true })));
      await db.meta.put({ key: 'cursor', value: res.cursor });
      // Fully caught up: anything the server didn't confirm wasn't actually earned.
      if (!res.more && (await db.outbox.count()) === 0) {
        await db.xp.filter((x) => !x.confirmed).delete();
        await db.unlocks.filter((x) => !x.confirmed).delete();
      }
    },
  );
}

async function run(db: PerstivaDb): Promise<void> {
  for (;;) {
    const s = session.get();
    if (!s || s.expired || s.user.id !== db.scope) return;
    const cursor = ((await db.meta.get('cursor'))?.value as number | undefined) ?? 0;
    const epoch = (await db.meta.get('epoch'))?.value as number | undefined;
    const { sent, changes } = await nextBatch(db);
    const res = await api.sync(s.user.id, { cursor, epoch, changes });
    if (session.get()?.user.id !== db.scope) return; // signed out meanwhile
    await applyResponse(db, sent, res);
    // Includes anything edited while this was under way.
    if (!res.more && !(await nextBatch(db)).sent.length) return;
  }
}

/** The lock stops two tabs from syncing the same database at once. */
export const withSyncLock = async (db: PerstivaDb, fn: () => Promise<void>): Promise<void> => {
  if (navigator.locks) await navigator.locks.request(`perstiva-sync-${db.scope}`, fn);
  else await fn();
};

let inFlight: Promise<void> | null = null;

/** Pushes local changes and pulls remote ones. Safe to call at any time; overlapping calls share one run. */
export function syncNow(db: PerstivaDb): Promise<void> {
  if (db.isGuest) return Promise.resolve();
  return (inFlight ??= (async () => {
    syncStatus.set({ ...syncStatus.get(), state: 'syncing' });
    try {
      await withSyncLock(db, () => run(db));
      syncStatus.set({ state: 'idle', at: Date.now() });
    } catch (e) {
      const code = e instanceof RequestError ? e.code : 'error';
      const s = session.get();
      if (code === 'signed_out' && s) setSession({ ...s, expired: true });
      syncStatus.set({
        state: code === 'signed_out' ? 'signed-out' : code === 'offline' ? 'offline' : 'error',
        at: syncStatus.get().at,
        message: e instanceof Error ? e.message : undefined,
      });
      throw e;
    } finally {
      inFlight = null;
    }
  })());
}

/** Keeps a database in sync while the app is open. Returns a stop function. */
export function startSync(db: PerstivaDb, watchOutbox: (onChange: () => void) => () => void): () => void {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const go = (delay: number) => {
    clearTimeout(timer);
    timer = setTimeout(() => {
      syncNow(db).then(
        () => go(POLL_MS),
        () => {
          if (!session.get()?.expired) go(20_000);
        },
      );
    }, delay);
  };
  const wake = () => {
    if (document.visibilityState === 'visible') go(0);
  };
  const unwatch = watchOutbox(() => go(1500));
  window.addEventListener('online', wake);
  document.addEventListener('visibilitychange', wake);
  go(0);
  return () => {
    clearTimeout(timer);
    unwatch();
    window.removeEventListener('online', wake);
    document.removeEventListener('visibilitychange', wake);
  };
}
