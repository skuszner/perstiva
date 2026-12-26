import { z } from 'zod';
import type { Day } from './dates';

export const MUSCLES = [
  'chest',
  'back',
  'shoulders',
  'biceps',
  'triceps',
  'forearms',
  'quadriceps',
  'hamstrings',
  'glutes',
  'calves',
  'core',
] as const;
export const EQUIPMENT = [
  'barbell',
  'dumbbell',
  'machine',
  'cable',
  'bodyweight',
  'kettlebell',
  'band',
  'smith',
  'other',
] as const;
export const CATEGORIES = ['compound', 'isolation'] as const;
/** `weight`: load is required. `bodyweight`: load is optional and means *added* weight. */
export const TRACKING = ['weight', 'bodyweight'] as const;
export const SET_TYPES = ['normal', 'warmup', 'drop', 'failure'] as const;

export type Muscle = (typeof MUSCLES)[number];
export type Equipment = (typeof EQUIPMENT)[number];
export type Category = (typeof CATEGORIES)[number];
export type Tracking = (typeof TRACKING)[number];
export type SetType = (typeof SET_TYPES)[number];

export const LIMITS = {
  maxCycle: 21,
  maxWeightKg: 1500,
  maxReps: 1000,
  maxSets: 60,
  maxExercises: 60,
} as const;

const id = z.uuid();
const instant = z.iso.datetime();
const day = z.iso.date().refine((d) => d >= '1970-01-01' && d < '2200-01-01', 'Date is out of range');
const name = z.string().trim().min(1, 'Give it a name').max(80, 'Keep the name under 80 characters');
const text = (max: number) => z.string().max(max);
const rest = z.number().int().min(0).max(1800).nullable();

export const exerciseSchema = z.object({
  id,
  name,
  description: text(2000),
  muscle: z.enum(MUSCLES),
  secondary: z.array(z.enum(MUSCLES)).max(MUSCLES.length),
  equipment: z.enum(EQUIPMENT),
  category: z.enum(CATEGORIES),
  tracking: z.enum(TRACKING),
  imageUrl: z
    .url({ protocol: /^https$/, error: 'Use a full https:// image link' })
    .max(500)
    .nullable(),
  createdAt: instant,
  updatedAt: instant,
});

export const routineExerciseSchema = z
  .object({
    id,
    exerciseId: id,
    targetSets: z.number().int().min(1).max(20),
    repsMin: z.number().int().min(1).max(100),
    repsMax: z.number().int().min(1).max(100),
    restSec: rest,
  })
  .refine((e) => e.repsMax >= e.repsMin, {
    path: ['repsMax'],
    error: 'The top of the rep range is below the bottom',
  });

export const routineSchema = z.object({
  id,
  name,
  description: text(1000),
  /** Weekdays this routine is planned for; 0 = Monday. */
  days: z.array(z.number().int().min(0).max(6)).max(7),
  exercises: z.array(routineExerciseSchema).max(LIMITS.maxExercises),
  createdAt: instant,
  updatedAt: instant,
});

export const setSchema = z.object({
  id,
  type: z.enum(SET_TYPES),
  weightKg: z.number().min(0).max(LIMITS.maxWeightKg).nullable(),
  reps: z.number().int().min(0).max(LIMITS.maxReps).nullable(),
  done: z.boolean(),
  doneAt: instant.nullable(),
});

/** Exercise details are copied in, so history never changes when an exercise is edited or deleted. */
export const workoutExerciseSchema = z.object({
  id,
  exerciseId: id,
  name,
  muscle: z.enum(MUSCLES),
  secondary: z.array(z.enum(MUSCLES)).max(MUSCLES.length),
  equipment: z.enum(EQUIPMENT),
  tracking: z.enum(TRACKING),
  notes: text(1000),
  restSec: rest,
  repsMin: z.number().int().min(1).max(100).nullable(),
  repsMax: z.number().int().min(1).max(100).nullable(),
  sets: z.array(setSchema).max(LIMITS.maxSets),
});

/** Local dates can only differ from UTC by the width of the world's timezones. */
export const dayFitsStart = (localDate: string, startedAt: string): boolean =>
  Math.abs(Date.parse(`${localDate}T12:00:00Z`) - Date.parse(startedAt)) <= 36 * 3_600_000;

export const workoutSchema = z
  .object({
    id,
    routineId: id.nullable(),
    name,
    status: z.enum(['active', 'completed']),
    startedAt: instant,
    completedAt: instant.nullable(),
    /** The day it counts towards: when it began in the user's timezone, unless they moved it to a day beside that. */
    localDate: day,
    pausedAt: instant.nullable(),
    pausedMs: z.number().int().min(0),
    durationSec: z.number().int().min(0).nullable(),
    notes: text(4000),
    exercises: z.array(workoutExerciseSchema).max(LIMITS.maxExercises),
    updatedAt: instant,
  })
  .superRefine((w, ctx) => {
    if (w.status === 'completed' && (!w.completedAt || w.durationSec === null))
      ctx.addIssue({ code: 'custom', message: 'A completed workout needs a finish time' });
    if (w.completedAt && w.completedAt < w.startedAt)
      ctx.addIssue({ code: 'custom', message: 'A workout cannot finish before it starts' });
    if (!dayFitsStart(w.localDate, w.startedAt))
      ctx.addIssue({ code: 'custom', message: 'Workout date does not match its start time' });
  });

export const settingsSchema = z.object({
  unit: z.enum(['kg', 'lb']),
  defaultRestSec: z.number().int().min(0).max(1800),
  autoRest: z.boolean(),
  /** Target history: each entry applies from that Monday until the next entry. */
  weeklyTargets: z
    .array(z.object({ from: day, target: z.number().int().min(1).max(7).nullable() }))
    .max(1000),
  /** Mondays of weeks marked as planned rest. */
  restWeeks: z.array(day).max(1000),
  /** A repeating plan of routine ids, with null for a rest day. Empty when not used. Defaulted for data saved before it existed. */
  cycle: z.array(id.nullable()).max(LIMITS.maxCycle).default([]),
  updatedAt: instant,
});

export type Exercise = z.infer<typeof exerciseSchema>;
export type RoutineExercise = z.infer<typeof routineExerciseSchema>;
export type Routine = z.infer<typeof routineSchema>;
export type WorkoutSet = z.infer<typeof setSchema>;
export type WorkoutExercise = z.infer<typeof workoutExerciseSchema>;
export type Workout = z.infer<typeof workoutSchema>;
export type Settings = z.infer<typeof settingsSchema>;

export const defaultSettings = (): Settings => ({
  unit: 'kg',
  defaultRestSec: 120,
  autoRest: true,
  weeklyTargets: [],
  restWeeks: [],
  cycle: [],
  updatedAt: new Date(0).toISOString(),
});

// ── Accounts ────────────────────────────────────────────────────────────────
export const emailSchema = z
  .string()
  .trim()
  .toLowerCase()
  .pipe(z.email('Enter a valid email address').max(254));
export const passwordSchema = z.string().min(10, 'Use at least 10 characters').max(200);
export const credentialsSchema = z.object({ email: emailSchema, password: passwordSchema });

/** What clearing all data leaves of the settings: how the app behaves, but not the training plan. */
export const clearedSettings = <T extends Settings>(s: T): T => ({
  ...s,
  weeklyTargets: [],
  restWeeks: [],
  cycle: [],
});

// ── Sync protocol ───────────────────────────────────────────────────────────
export const SETTINGS_ID = 'settings';
export type EntityType = 'exercise' | 'routine' | 'workout' | 'settings';
export interface EntityMap {
  exercise: Exercise;
  routine: Routine;
  workout: Workout;
  settings: Settings;
}

/** `data` stays loosely typed here: each change is validated on its own so one bad record can't block the rest. */
export const changeSchema = z.object({
  type: z.enum(['exercise', 'routine', 'workout', 'settings']),
  id: z.string().max(64),
  /** Server revision this edit was based on; null if the server has never sent us this record. */
  baseRev: z.number().int().nullable(),
  updatedAt: instant,
  data: z.unknown(), // null = delete
  /** On a delete: the device knew this workout was finished, so it's meant and not just out of date. */
  finished: z.boolean().optional(),
});
export const syncRequestSchema = z.object({
  cursor: z.number().int().min(0),
  /** How many times the account had been cleared when this device last synced; absent if it never has. */
  epoch: z.number().int().min(0).optional(),
  changes: z.array(changeSchema).max(200),
});
export type Change = z.infer<typeof changeSchema>;
export type SyncRequest = z.infer<typeof syncRequestSchema>;

export interface RemoteChange {
  type: EntityType;
  id: string;
  rev: number;
  data: unknown | null;
}
export interface SyncResponse {
  cursor: number;
  epoch: number;
  /** The account was cleared since this device last synced. Nothing it sent was saved; it must drop its copy and start over. */
  reset: boolean;
  more: boolean;
  changes: RemoteChange[];
  rejected: { type: EntityType; id: string; reason: string }[];
  xp: XpEvent[];
  achievements: Unlock[];
}

export interface XpEvent {
  /** Identifies what was rewarded, so the same thing can never pay out twice. */
  key: string;
  kind: 'workout' | 'record' | 'week' | 'achievement';
  amount: number;
  label: string;
  day: Day;
  at: string;
}
export interface Unlock {
  id: string;
  at: string;
}
