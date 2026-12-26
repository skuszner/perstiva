import { createStore, local } from './store';

/** Stored as an end time, so it stays right through refreshes, sleep and background throttling. */
export interface Rest {
  endsAt: number;
  totalSec: number;
  /** Missing on a rest saved by an older version. */
  startedAt?: number;
  label: string;
}

const saved = local.get<Rest>('rest');
export const rest = createStore<Rest | null>(saved && saved.endsAt > Date.now() ? saved : null);
const set = (r: Rest | null) => {
  local.set('rest', r);
  rest.set(r);
};

let audio: AudioContext | null = null;
export function startRest(sec: number, label: string): void {
  if (sec <= 0) return;
  // Browsers only allow sound that was set up during a tap.
  try {
    audio ??= new AudioContext();
    void audio.resume();
  } catch {
    audio = null;
  }
  const startedAt = Date.now();
  set({ startedAt, endsAt: startedAt + sec * 1000, totalSec: sec, label });
}
export function adjustRest(deltaSec: number): void {
  const r = rest.get();
  if (!r) return;
  const endsAt = r.endsAt + deltaSec * 1000;
  if (endsAt <= Date.now()) set(null);
  else set({ ...r, endsAt, totalSec: Math.max(r.totalSec, Math.ceil((endsAt - Date.now()) / 1000)) });
}
export const stopRest = (): void => set(null);

/** After this long, a beep no longer tells you anything. */
const LATE_MS = 3000;

export function finishRest(): void {
  const endedAt = rest.get()?.endsAt ?? 0;
  set(null);
  const timely = () => !rest.get() && Date.now() - endedAt < LATE_MS;
  if (!timely()) return;
  navigator.vibrate?.([200, 100, 200]);
  // Phones switch sound off in the background, and notes added then would play at the next set instead.
  void audio?.resume().then(
    () => timely() && beep(),
    () => {},
  );
}
function beep(): void {
  if (audio?.state !== 'running') return;
  for (const [i, freq] of [660, 880].entries()) {
    const at = audio.currentTime + i * 0.18;
    const osc = audio.createOscillator();
    const gain = audio.createGain();
    osc.frequency.value = freq;
    gain.gain.setValueAtTime(0.15, at);
    gain.gain.exponentialRampToValueAtTime(0.001, at + 0.3);
    osc.connect(gain).connect(audio.destination);
    osc.start(at);
    osc.stop(at + 0.3);
  }
}
