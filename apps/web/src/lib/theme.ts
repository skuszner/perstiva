import { createStore } from './store';

export type ThemePref = 'system' | 'light' | 'dark';
const KEY = 'perstiva.theme';
const media = matchMedia('(prefers-color-scheme: dark)');
const read = (): ThemePref => {
  try {
    const t = localStorage.getItem(KEY);
    return t === 'light' || t === 'dark' ? t : 'system';
  } catch {
    return 'system';
  }
};
export const themePref = createStore<ThemePref>(read());

function apply() {
  const t = themePref.get();
  document.documentElement.dataset.theme = t === 'system' ? (media.matches ? 'dark' : 'light') : t;
  document
    .querySelector('meta[name="theme-color"]')
    ?.setAttribute('content', getComputedStyle(document.documentElement).getPropertyValue('--bg').trim());
}
export function setTheme(t: ThemePref) {
  // Stored as a bare string because public/theme.js reads it before the app loads.
  try {
    if (t === 'system') localStorage.removeItem(KEY);
    else localStorage.setItem(KEY, t);
  } catch {
    /* private mode */
  }
  themePref.set(t);
  apply();
}
media.addEventListener('change', apply);
apply();
