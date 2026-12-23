import { useSyncExternalStore } from 'react';

/** Minimal observable value for the few things that live outside the database. */
export function createStore<T>(initial: T) {
  let value = initial;
  const listeners = new Set<() => void>();
  const subscribe = (fn: () => void) => {
    listeners.add(fn);
    return () => void listeners.delete(fn);
  };
  return {
    get: () => value,
    set(next: T) {
      value = next;
      listeners.forEach((fn) => fn());
    },
    subscribe,
    use: () => useSyncExternalStore(subscribe, () => value),
  };
}

/** Storage can be blocked or full; preferences should degrade rather than crash the app. */
export const local = {
  get<T>(key: string): T | null {
    try {
      return JSON.parse(localStorage.getItem(`perstiva.${key}`) ?? 'null') as T | null;
    } catch {
      return null;
    }
  },
  set(key: string, value: unknown): void {
    try {
      if (value === null) localStorage.removeItem(`perstiva.${key}`);
      else localStorage.setItem(`perstiva.${key}`, JSON.stringify(value));
    } catch {
      /* private mode */
    }
  },
};
