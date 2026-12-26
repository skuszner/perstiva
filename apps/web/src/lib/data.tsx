import { createContext, use, useEffect, useMemo, useState, type ReactNode } from 'react';
import { liveQuery } from 'dexie';
import { useLiveQuery } from 'dexie-react-hooks';
import {
  CATALOG,
  SETTINGS_ID,
  analyseRecords,
  byCompletion,
  computeStanding,
  isImprovement,
  latestPerformances,
  localDay,
  type Bests,
  type Exercise,
  type Performance,
  type PersonalRecord,
  type Routine,
  type Settings,
  type Standing,
  type Unlock,
  type Workout,
  type XpEvent,
} from '@perstiva/core';
import { save, settingsOf, type PerstivaDb } from './db';
import { session, useCurrentDb } from './session';
import { startSync } from './sync';

interface Data {
  db: PerstivaDb;
  exercises: Exercise[];
  exerciseById: Map<string, Exercise>;
  customIds: Set<string>;
  routines: Routine[];
  /** Completed workouts, newest first. */
  history: Workout[];
  settings: Settings;
  xp: XpEvent[];
  unlocks: Unlock[];
  /** Every record including first-time baselines, oldest first. */
  records: PersonalRecord[];
  bests: Map<string, Bests>;
  previous: Map<string, Performance>;
  standing: Standing;
  today: string;
}
const DataContext = createContext<Data | null>(null);

export function useData(): Data {
  const d = use(DataContext);
  if (!d) throw new Error('useData outside DataProvider');
  return d;
}

export function DataProvider({ children, fallback }: { children: ReactNode; fallback: ReactNode }) {
  const db = useCurrentDb();
  // Remount per database so one account's data can never linger on screen for another.
  return (
    <Loaded key={db.scope} db={db} fallback={fallback}>
      {children}
    </Loaded>
  );
}

function useToday(): string {
  const [today, setToday] = useState(() => localDay());
  useEffect(() => {
    const check = () => setToday(localDay());
    const t = setInterval(check, 60_000);
    document.addEventListener('visibilitychange', check);
    return () => {
      clearInterval(t);
      document.removeEventListener('visibilitychange', check);
    };
  }, []);
  return today;
}

function Loaded({ db, children, fallback }: { db: PerstivaDb; children: ReactNode; fallback: ReactNode }) {
  const s = session.use();
  const online = !!s && !s.expired;
  const today = useToday();
  const custom = useLiveQuery(() => db.exercises.toArray(), [db]);
  const routines = useLiveQuery(() => db.routines.toArray(), [db]);
  // The status index means edits to the active workout don't re-run this.
  const completed = useLiveQuery(() => db.workouts.where('status').equals('completed').toArray(), [db]);
  const settingsRow = useLiveQuery(async () => ({ row: await db.settings.get(SETTINGS_ID) }), [db]);
  const xp = useLiveQuery(() => db.xp.toArray(), [db]);
  const unlocks = useLiveQuery(() => db.unlocks.toArray(), [db]);

  useEffect(() => {
    if (db.isGuest || !online) return;
    return startSync(db, (onChange) => {
      let last = '';
      const sub = liveQuery(() => db.outbox.toArray()).subscribe((entries) => {
        const pending = entries
          .filter((e) => !e.error)
          .map((e) => e.token)
          .join();
        if (pending && pending !== last) onChange();
        last = pending;
      });
      return () => sub.unsubscribe();
    });
  }, [db, online]);

  const training = useMemo(() => {
    if (!completed) return null;
    const history = [...completed].sort((a, b) => byCompletion(b, a));
    return { history, previous: latestPerformances(history), ...analyseRecords(history) };
  }, [completed]);
  const settings = useMemo(() => (settingsRow ? settingsOf(settingsRow.row) : null), [settingsRow]);
  const library = useMemo(() => {
    if (!custom) return null;
    const exercises = [...CATALOG, ...custom].sort((a, b) => a.name.localeCompare(b.name));
    return {
      exercises,
      exerciseById: new Map(exercises.map((e) => [e.id, e])),
      customIds: new Set(custom.map((e) => e.id)),
    };
  }, [custom]);
  const standing = useMemo(
    () => (training && settings && xp ? computeStanding(training.history, settings, xp, today) : null),
    [training, settings, xp, today],
  );

  const data = useMemo<Data | null>(
    () =>
      training && settings && library && standing && routines && xp && unlocks
        ? {
            db,
            today,
            settings,
            standing,
            ...training,
            ...library,
            routines: [...routines].sort((a, b) => a.createdAt.localeCompare(b.createdAt)),
            xp: [...xp].sort((a, b) => b.at.localeCompare(a.at)),
            unlocks: [...unlocks].sort((a, b) => b.at.localeCompare(a.at)),
          }
        : null,
    [db, today, settings, standing, training, library, routines, xp, unlocks],
  );

  return data ? <DataContext value={data}>{children}</DataContext> : fallback;
}

/** The last answer, shown while a newly opened page looks it up again, so the page doesn't blink. */
let lastActive: { db: PerstivaDb; workout: Workout | null } | undefined;

/** The workout in progress: `undefined` while loading, `null` when there isn't one. */
export function useActiveWorkout(): Workout | null | undefined {
  const { db } = useData();
  return useLiveQuery(
    async () => {
      const all = await db.workouts.where('status').equals('active').toArray();
      const workout = all.sort((a, b) => b.startedAt.localeCompare(a.startedAt))[0] ?? null;
      lastActive = { db, workout };
      return workout;
    },
    [db],
    (lastActive?.db === db && lastActive.workout) || undefined,
  );
}

export const improvements = (records: PersonalRecord[]): PersonalRecord[] =>
  records.filter(isImprovement).reverse();

export function countByWorkout(records: { workoutId: string }[]): Map<string, number> {
  const m = new Map<string, number>();
  for (const r of records) m.set(r.workoutId, (m.get(r.workoutId) ?? 0) + 1);
  return m;
}

export const saveSettings = (db: PerstivaDb, current: Settings, patch: Partial<Settings>) =>
  save(db, 'settings', { ...current, ...patch });
