import Dexie, { type Table } from 'dexie';
import {
  SETTINGS_ID,
  clearedSettings,
  applyEdit,
  defaultSettings,
  newId,
  type EntityMap,
  type EntityType,
  type Exercise,
  type Routine,
  type Settings,
  type Snapshot,
  type Unlock,
  type Workout,
  type XpEvent,
} from '@perstiva/core';

/** `_rev` is the server revision this copy came from; absent until the record has synced. */
export type Local<T> = T & { _rev?: number };
export type LocalSettings = Local<Settings> & { id: typeof SETTINGS_ID };

/** A record with changes the server hasn't confirmed. */
export interface OutboxEntry {
  key: string;
  type: EntityType;
  id: string;
  /** Changes on every edit, so an edit made during a sync isn't mistaken for the one just sent. */
  token: string;
  deleted: boolean;
  /** Set when a finished workout is deleted, so the server knows it was on purpose. */
  finished?: boolean;
  updatedAt: string;
  baseRev: number | null;
  error?: string;
}

/**
 * Everything the app shows is read from here and written here first; the network only ever syncs
 * this database in the background. Guests and each account get separate databases.
 */
export class PerstivaDb extends Dexie {
  exercises!: Table<Local<Exercise>, string>;
  routines!: Table<Local<Routine>, string>;
  workouts!: Table<Local<Workout>, string>;
  settings!: Table<LocalSettings, string>;
  /** `confirmed: false` marks rewards calculated on this device that the server hasn't issued yet. */
  xp!: Table<XpEvent & { confirmed: boolean }, string>;
  unlocks!: Table<Unlock & { confirmed: boolean }, string>;
  outbox!: Table<OutboxEntry, string>;
  meta!: Table<{ key: string; value: unknown }, string>;

  constructor(readonly scope: string) {
    super(`perstiva-${scope}`);
    this.version(1).stores({
      exercises: 'id',
      routines: 'id',
      workouts: 'id, status',
      settings: 'id',
      xp: 'key',
      unlocks: 'id',
      outbox: 'key',
      meta: 'key',
    });
  }
  get isGuest(): boolean {
    return this.scope === GUEST;
  }
}
export const GUEST = 'guest';

const TABLES = {
  exercise: 'exercises',
  routine: 'routines',
  workout: 'workouts',
  settings: 'settings',
} as const;
export const tableFor = (db: PerstivaDb, type: EntityType) =>
  db.table<{ updatedAt: string; _rev?: number }, string>(TABLES[type]);

/** Always moves forward, even if the device clock doesn't. */
function nextStamp(previous?: string): string {
  const now = Date.now();
  return new Date(previous ? Math.max(now, Date.parse(previous) + 1) : now).toISOString();
}

async function queue(
  db: PerstivaDb,
  type: EntityType,
  id: string,
  updatedAt: string,
  baseRev: number | undefined,
  deleted: boolean,
  finished = false,
) {
  if (db.isGuest) return;
  await db.outbox.put({
    key: `${type}:${id}`,
    type,
    id,
    token: newId(),
    deleted,
    updatedAt,
    baseRev: baseRev ?? null,
    ...(finished && { finished }),
  });
}

export async function save<K extends EntityType>(
  db: PerstivaDb,
  type: K,
  record: EntityMap[K],
): Promise<void> {
  const table = tableFor(db, type);
  const id = type === 'settings' ? SETTINGS_ID : (record as { id: string }).id;
  await db.transaction('rw', table, db.outbox, async () => {
    const old = await table.get(id);
    const updatedAt = nextStamp(old?.updatedAt);
    await table.put({ ...record, id, updatedAt, _rev: old?._rev } as never);
    await queue(db, type, id, updatedAt, old?._rev, false);
  });
}

/**
 * Saves what was changed in an editor, given the record as it was when the editor opened. Changes that
 * arrived from another device while it was open are kept.
 */
export const saveEdit = <K extends 'exercise' | 'routine' | 'workout'>(
  db: PerstivaDb,
  type: K,
  before: EntityMap[K],
  after: EntityMap[K],
): Promise<void> => {
  const table = tableFor(db, type);
  return db.transaction('rw', table, db.outbox, async () => {
    const latest = (await table.get(after.id)) as EntityMap[K] | undefined;
    await save(db, type, latest ? applyEdit(before, after, latest) : after);
  });
};

/** Changes settings from their latest state, so quick changes and other devices' can't overwrite each other. */
export const updateSettings = (db: PerstivaDb, fn: (s: Settings) => Settings): Promise<void> =>
  db.transaction('rw', db.settings, db.outbox, async () => {
    const old = settingsOf(await db.settings.get(SETTINGS_ID));
    const next = fn(old);
    if (next !== old) await save(db, 'settings', next);
  });

/** Read-modify-write in one transaction, so quick successive edits can't overwrite each other. */
export async function update<K extends 'routine' | 'workout'>(
  db: PerstivaDb,
  type: K,
  id: string,
  fn: (record: EntityMap[K]) => EntityMap[K],
): Promise<EntityMap[K] | undefined> {
  const table = tableFor(db, type);
  return db.transaction('rw', table, db.outbox, async () => {
    const old = (await table.get(id)) as Local<EntityMap[K]> | undefined;
    if (!old) return undefined;
    const next = fn(old);
    if (next === old) return old;
    const updatedAt = nextStamp(old.updatedAt);
    await table.put({ ...next, updatedAt, _rev: old._rev } as never);
    await queue(db, type, id, updatedAt, old._rev, false);
    return next;
  });
}

export async function remove(
  db: PerstivaDb,
  type: 'exercise' | 'routine' | 'workout',
  id: string,
): Promise<void> {
  const table = tableFor(db, type);
  await db.transaction('rw', table, db.outbox, async () => {
    const old = await table.get(id);
    if (!old) return;
    await table.delete(id);
    const finished = (old as Partial<Workout>).status === 'completed';
    await queue(db, type, id, nextStamp(old.updatedAt), old._rev, true, finished);
  });
}

/** Erases everything on this device except preferences, including changes that never synced. */
export async function wipe(db: PerstivaDb): Promise<void> {
  await db.transaction('rw', db.tables, async () => {
    const settings = await db.settings.get(SETTINGS_ID);
    await Promise.all(db.tables.map((t) => t.clear()));
    if (settings) await db.settings.put(clearedSettings(settings));
  });
}

const strip = <T extends object>({ _rev, ...rest }: Local<T>): T => rest as unknown as T;

export async function snapshot(db: PerstivaDb): Promise<Snapshot> {
  const [exercises, routines, workouts, settings] = await Promise.all([
    db.exercises.toArray(),
    db.routines.toArray(),
    db.workouts.toArray(),
    db.settings.get(SETTINGS_ID),
  ]);
  return {
    exercises: exercises.map(strip),
    routines: routines.map(strip),
    workouts: workouts.map(strip),
    settings: settings ? settingsOf(settings) : null,
  };
}
export function settingsOf(row: LocalSettings | undefined): Settings {
  if (!row) return defaultSettings();
  const { id: _id, _rev, ...settings } = row;
  return { ...defaultSettings(), ...settings }; // fills in anything added since it was saved
}
export const hasContent = async (db: PerstivaDb): Promise<boolean> =>
  (await Promise.all([db.workouts.count(), db.routines.count(), db.exercises.count()])).some((n) => n > 0);
