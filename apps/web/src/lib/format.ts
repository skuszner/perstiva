import {
  formatWeight,
  type Day,
  type PersonalRecord,
  type RecordKind,
  type Routine,
  type SetType,
  type Unit,
  type WorkoutSet,
} from '@perstiva/core';

export const DAY_NAMES = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
export const REST_OPTIONS = [0, 30, 45, 60, 75, 90, 120, 150, 180, 210, 240, 300, 420, 600];

const asDate = (day: Day) => new Date(`${day}T12:00:00`);
export const fmtDay = (day: Day, today?: Day): string => {
  if (today) {
    const diff = Math.round((asDate(today).getTime() - asDate(day).getTime()) / 86_400_000);
    if (diff === 0) return 'Today';
    if (diff === 1) return 'Yesterday';
  }
  const sameYear = day.slice(0, 4) === (today ?? new Date().getFullYear().toString()).slice(0, 4);
  return asDate(day).toLocaleDateString('en-GB', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    ...(!sameYear && { year: 'numeric' }),
  });
};
export const fmtLong = (day: Day) =>
  asDate(day).toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' });
export const fmtShort = (day: Day) =>
  asDate(day).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
export const fmtMonth = (month: string, long = false) =>
  asDate(`${month.slice(0, 7)}-01`).toLocaleDateString(
    'en-GB',
    long ? { month: 'long', year: 'numeric' } : { month: 'short' },
  );
export const fmtTime = (iso: string) =>
  new Date(iso).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

export function fmtDuration(sec: number): string {
  const m = Math.round(sec / 60);
  return m < 60 ? `${m} min` : `${Math.floor(m / 60)} h ${m % 60 ? `${m % 60} min` : ''}`.trim();
}
export function fmtClock(ms: number): string {
  const s = Math.max(0, Math.floor(ms / 1000));
  const p = (n: number) => String(n).padStart(2, '0');
  const h = Math.floor(s / 3600);
  return h ? `${h}:${p(Math.floor(s / 60) % 60)}:${p(s % 60)}` : `${Math.floor(s / 60)}:${p(s % 60)}`;
}
export const fmtRest = (sec: number | null) =>
  sec === null ? 'Default' : sec === 0 ? 'Off' : fmtClock(sec * 1000);
export const plural = (n: number, one: string, many = `${one}s`) =>
  `${n.toLocaleString('en')} ${n === 1 ? one : many}`;
export const fmtRoutineSize = (r: Routine) =>
  `${plural(r.exercises.length, 'exercise')} · ${plural(
    r.exercises.reduce((n, e) => n + e.targetSets, 0),
    'set',
  )}`;
export const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

export function fmtSet(s: Pick<WorkoutSet, 'weightKg' | 'reps'>, unit: Unit, bodyweight = false): string {
  if (!s.weightKg)
    return bodyweight || s.weightKg === null ? plural(s.reps ?? 0, 'rep') : `0 × ${s.reps ?? 0}`;
  return `${bodyweight ? '+' : ''}${formatWeight(s.weightKg, unit)} × ${s.reps ?? 0}`;
}
export const SET_TYPE_LABEL: Record<SetType, string> = {
  normal: 'Working set',
  warmup: 'Warm-up',
  drop: 'Drop set',
  failure: 'To failure',
};
export const RECORD_LABEL: Record<RecordKind, string> = {
  weight: 'Heaviest weight',
  e1rm: 'Estimated 1RM',
  reps: 'Most reps',
  volume: 'Session volume',
};

export function fmtRecord(r: PersonalRecord, unit: Unit): string {
  if (r.kind === 'reps')
    return r.weightKg ? `${r.value} reps at ${formatWeight(r.weightKg, unit)} ${unit}` : `${r.value} reps`;
  return `${formatWeight(r.value, unit, r.kind === 'weight' ? 2 : r.kind === 'e1rm' ? 1 : 0)} ${unit}`;
}
export function fmtGain(r: Pick<PersonalRecord, 'kind' | 'value' | 'previous'>, unit: Unit): string | null {
  if (r.previous === null) return null;
  const d = r.value - r.previous;
  return r.kind === 'reps' ? `+${d}` : `+${formatWeight(d, unit, 1)} ${unit}`;
}
