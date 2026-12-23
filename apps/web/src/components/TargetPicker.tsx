import { useState } from 'react';
import { localDay, withTarget, type Settings } from '@perstiva/core';
import { useData } from '../lib/data';
import { save } from '../lib/db';
import { settleProgression } from '../lib/progression';
import { toastError } from '../ui/toast';
import { cx } from '../ui';

export function TargetPicker({ value }: { value: number | null }) {
  const { db, settings } = useData();
  const [busy, setBusy] = useState(false);
  const pick = async (n: number | null) => {
    setBusy(true);
    try {
      const next: Settings = withTarget(settings, n, localDay());
      await save(db, 'settings', next);
      await settleProgression(db);
    } catch (e) {
      toastError(e);
    } finally {
      setBusy(false);
    }
  };
  return (
    <div role="group" aria-label="Training days per week" className="grid max-w-sm grid-cols-7 gap-1.5">
      {[1, 2, 3, 4, 5, 6, 7].map((n) => (
        <button
          key={n}
          type="button"
          disabled={busy}
          aria-pressed={value === n}
          onClick={() => pick(value === n ? null : n)}
          className={cx(
            'h-11 rounded-lg border font-medium transition-colors',
            value === n ? 'border-accent bg-accent text-accent-ink' : 'border-line hover:bg-raised',
          )}
        >
          {n}
        </button>
      ))}
    </div>
  );
}
