/**
 * Calendar helpers. A "day" is a `YYYY-MM-DD` string captured in the user's own timezone when a
 * workout starts, so the browser and the server always agree on which week it belongs to.
 * Weeks start on Monday and are identified by that Monday's date.
 */
export type Day = string;

const MS_DAY = 86_400_000;

const toUtc = (day: Day) => Date.parse(`${day}T00:00:00Z`);
const fromUtc = (ms: number): Day => new Date(ms).toISOString().slice(0, 10);

export function localDay(d: Date = new Date()): Day {
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}
export const addDays = (day: Day, n: number): Day => fromUtc(toUtc(day) + n * MS_DAY);
export const daysBetween = (a: Day, b: Day): number => Math.round((toUtc(b) - toUtc(a)) / MS_DAY);
/** 0 = Monday … 6 = Sunday */
export const weekdayOf = (day: Day): number => (new Date(toUtc(day)).getUTCDay() + 6) % 7;
export const weekOf = (day: Day): Day => addDays(day, -weekdayOf(day));
export const monthOf = (day: Day): string => day.slice(0, 7);

/** Every Monday from `from`'s week through `to`'s week, inclusive. */
export function weeksInRange(from: Day, to: Day): Day[] {
  const out: Day[] = [];
  for (let w = weekOf(from), end = weekOf(to); w <= end; w = addDays(w, 7)) out.push(w);
  return out;
}
export function monthsInRange(from: Day, to: Day): string[] {
  const out: string[] = [];
  let [y, m] = from.split('-').map(Number) as [number, number];
  for (let k = monthOf(from); k <= monthOf(to); k = `${y}-${String(m).padStart(2, '0')}`) {
    out.push(k);
    if (++m > 12) {
      m = 1;
      y++;
    }
  }
  return out;
}
