import { createStore } from './store';

/** Chrome, Edge and Samsung Internet send this once the site can be installed. TypeScript doesn't know it yet. */
interface InstallEvent extends Event {
  prompt(): Promise<unknown>;
}

const offer = createStore<InstallEvent | null>(null);
// It can arrive before anything is on screen, so main.tsx loads this file first.
addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault();
  offer.set(e as InstallEvent);
});
addEventListener('appinstalled', () => offer.set(null));

const installed =
  matchMedia('(display-mode: standalone)').matches ||
  (navigator as { standalone?: boolean }).standalone === true;
// iPads call themselves Macs, but no Mac has a touchscreen.
const apple =
  /iPhone|iPad|iPod/.test(navigator.userAgent) ||
  (navigator.userAgent.includes('Macintosh') && navigator.maxTouchPoints > 1);

/** How this browser installs the app: it can ask by itself, it needs steps to follow, or it can't. */
export function useInstallWay(): 'ask' | 'steps' | null {
  const ready = offer.use();
  if (installed) return null;
  if (ready) return 'ask';
  return apple ? 'steps' : null;
}

export async function askToInstall(): Promise<void> {
  const e = offer.get();
  // Each offer works once. The browser sends another if they change their mind.
  offer.set(null);
  await e?.prompt();
}
