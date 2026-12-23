import { useEffect } from 'react';
import { createStore } from '../lib/store';

interface Toast {
  id: number;
  text: string;
  tone: 'default' | 'error';
  action?: { label: string; run: () => void };
  ms: number;
}
const toasts = createStore<Toast[]>([]);
let seq = 0;
const dismiss = (id: number) => toasts.set(toasts.get().filter((t) => t.id !== id));

export function toast(text: string, opts: { tone?: Toast['tone']; action?: Toast['action'] } = {}): void {
  const t: Toast = {
    id: ++seq,
    text,
    tone: opts.tone ?? 'default',
    action: opts.action,
    ms: opts.action ? 7000 : 4000,
  };
  toasts.set([...toasts.get().slice(-2), t]);
}
export const toastError = (e: unknown): void =>
  toast(e instanceof Error ? e.message : 'Something went wrong. Try again.', { tone: 'error' });

export function Toaster() {
  const list = toasts.use();
  return (
    <div
      aria-live="polite"
      className="pointer-events-none fixed inset-x-0 top-[calc(env(safe-area-inset-top)+12px)] z-60 flex flex-col items-center gap-2 px-4"
    >
      {list.map((t) => (
        <ToastRow key={t.id} t={t} />
      ))}
    </div>
  );
}
function ToastRow({ t }: { t: Toast }) {
  useEffect(() => {
    const x = setTimeout(() => dismiss(t.id), t.ms);
    return () => clearTimeout(x);
  }, [t]);
  return (
    <div
      role={t.tone === 'error' ? 'alert' : 'status'}
      className="pointer-events-auto flex max-w-md animate-rise items-center gap-4 rounded-lg bg-ink px-4 py-2.5 text-sm text-bg shadow-pop"
    >
      <span>{t.text}</span>
      {t.action && (
        <button
          className="-my-2.5 -mr-2 px-2 py-2.5 font-semibold underline underline-offset-4"
          onClick={() => {
            t.action!.run();
            dismiss(t.id);
          }}
        >
          {t.action.label}
        </button>
      )}
    </div>
  );
}
