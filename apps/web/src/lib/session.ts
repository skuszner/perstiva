import { useMemo } from 'react';
import { api, type User } from './api';
import { GUEST, PerstivaDb, hasContent, snapshot, save, wipe } from './db';
import { planMerge, type Snapshot } from '@perstiva/core';
import { createStore, local } from './store';
import { settleProgression } from './progression';
import { syncNow, withSyncLock } from './sync';

/** Once expired, data stays on the device until they sign in again. The tokens themselves are kept by `lib/api`. */
export interface Session {
  user: User;
  expired?: boolean;
}

export const session = createStore<Session | null>(local.get<Session>('session'));
export function setSession(next: Session | null): void {
  local.set('session', next);
  session.set(next);
}
window.addEventListener('storage', (e) => {
  if (e.key === 'perstiva.session') session.set(local.get('session'));
});

const open = new Map<string, PerstivaDb>();
export function openDb(scope: string): PerstivaDb {
  let db = open.get(scope);
  if (!db) open.set(scope, (db = new PerstivaDb(scope)));
  return db;
}
export function useCurrentDb(): PerstivaDb {
  const scope = session.use()?.user.id ?? GUEST;
  return useMemo(() => openDb(scope), [scope]);
}
async function dropDb(scope: string) {
  await openDb(scope).delete();
  open.delete(scope);
}

export const guestHasContent = () => hasContent(openDb(GUEST));

/** Adds a snapshot to a database without touching what's already there. */
export async function mergeInto(db: PerstivaDb, source: Snapshot, suffix?: string) {
  const plan = planMerge(source, await snapshot(db), suffix);
  if (plan.settings) await save(db, 'settings', plan.settings);
  for (const e of plan.exercises) await save(db, 'exercise', e);
  for (const r of plan.routines) await save(db, 'routine', r);
  for (const w of plan.workouts) await save(db, 'workout', w);
  await settleProgression(db);
  return plan;
}

/**
 * Moves guest data into the signed-in account. The guest copy is erased only once the server has
 * confirmed every record, so an interruption at any point loses nothing and can simply be retried.
 */
export async function moveGuestData(): Promise<{ moved: number; complete: boolean }> {
  const s = session.get();
  if (!s || s.expired) throw new Error('Sign in first');
  const db = openDb(s.user.id);
  const guest = openDb(GUEST);
  await syncNow(db); // fetch the account first so duplicates can be recognised
  const source = await snapshot(guest);
  const plan = await mergeInto(db, source, 'guest');
  const moved = plan.exercises.length + plan.routines.length + plan.workouts.length;
  try {
    // A sync already under way may have started before the merge, so repeat until the queue drains.
    for (let i = 0; i < 20 && (await db.outbox.filter((e) => !e.error).count()) > 0; i++) await syncNow(db);
  } catch {
    return { moved, complete: false };
  }
  const complete = (await db.outbox.count()) === 0;
  if (complete) await dropDb(GUEST);
  return { moved, complete };
}

export const unsyncedCount = async (): Promise<number> => {
  const s = session.get();
  return s ? openDb(s.user.id).outbox.count() : 0;
};

/** Signs out and removes this account's data from the device; it remains on the server. */
export async function signOut(): Promise<void> {
  const s = session.get();
  if (!s) return;
  await api.logout();
  setSession(null);
  await dropDb(s.user.id);
}
/** Erases all training data, for guests on this device and for accounts everywhere. */
export async function clearData(db: PerstivaDb, password: string): Promise<void> {
  if (db.isGuest) await wipe(db);
  else {
    const s = session.get();
    if (!s || s.expired || s.user.id !== db.scope) throw new Error('Sign in first');
    // Server first: if that fails nothing has changed, and if only its reply is lost the next sync finishes the job.
    await withSyncLock(db, async () => {
      await api.clearData(s.user, password);
      await wipe(db);
    });
    void syncNow(db).catch(() => {}); // reported by the sync status
  }
}
export async function deleteAccount(password: string): Promise<void> {
  const s = session.get();
  if (!s || s.expired) throw new Error('Sign in first');
  await api.deleteAccount(s.user, password);
  setSession(null);
  await dropDb(s.user.id);
}
