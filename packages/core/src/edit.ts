/** Compares plain data. The order of an object's keys doesn't matter: the database returns them in its own order. */
export function same(a: unknown, b: unknown): boolean {
  if (a === b) return true;
  if (typeof a !== 'object' || typeof b !== 'object' || !a || !b || Array.isArray(a) !== Array.isArray(b))
    return false;
  const [x, y] = [a as Record<string, unknown>, b as Record<string, unknown>];
  const keys = Object.keys(x);
  return keys.length === Object.keys(y).length && keys.every((k) => k in y && same(x[k], y[k]));
}

/**
 * Carries an edit over to a newer copy of the same record. Only the fields that were changed between
 * `before` and `after` are taken, so whatever another device changed in the meantime stays.
 */
export function applyEdit<T extends object>(before: T, after: T, latest: T): T {
  const changed = (Object.keys(after) as (keyof T)[]).filter((k) => !same(before[k], after[k]));
  return { ...latest, ...Object.fromEntries(changed.map((k) => [k, after[k]])) };
}
