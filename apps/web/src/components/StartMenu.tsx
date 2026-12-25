import { useState, type ReactNode } from 'react';
import { Play, Plus } from 'lucide-react';
import { musclesPlanned, type Routine } from '@perstiva/core';
import { useStartWorkout } from '../lib/actions';
import { useData } from '../lib/data';
import { plural } from '../lib/format';
import { useUpNext } from '../lib/plan';
import { Dialog } from '../ui';
import { toastError } from '../ui/toast';
import { WorkedThumb } from './MuscleMap';

/** For the general Start buttons: asks what to train, or starts straight away when there are no routines to choose from. */
export function useStartMenu(): { open: () => void; menu: ReactNode } {
  const { exerciseById } = useData();
  const start = useStartWorkout();
  const upNext = useUpNext();
  const [shown, setShown] = useState(false);
  const go = (r?: Routine) => {
    setShown(false);
    start(r).catch(toastError);
  };
  const thumb = (r: Routine, size?: string) => (
    <WorkedThumb worked={musclesPlanned(r.exercises, exerciseById)} size={size} />
  );
  const row =
    'flex w-full items-center gap-3 rounded-lg px-3 py-1.5 text-left font-medium transition-colors hover:bg-raised';

  return {
    open: () => (upNext ? setShown(true) : go()),
    menu: upNext && (
      <Dialog open={shown} onClose={() => setShown(false)} title="Start a workout">
        <button
          type="button"
          data-theme="dark"
          onClick={() => go(upNext.next)}
          className="hero flex w-full items-center gap-3 rounded-xl bg-surface p-3 pr-4 text-left transition-[filter] hover:brightness-110"
        >
          {thumb(upNext.next, 'size-16')}
          <span className="min-w-0 flex-1">
            <span className="block cast text-2xl break-words uppercase">{upNext.next.name}</span>
            <span className="mt-0.5 block text-sm text-ink-2">{upNext.status}</span>
          </span>
          <span className="grid size-10 shrink-0 place-items-center rounded-full bg-accent text-accent-ink">
            <Play className="size-5 fill-current" aria-hidden />
          </span>
        </button>
        <ul className="-mx-2 mt-2">
          {upNext.others.map((r) => (
            <li key={r.id}>
              <button type="button" className={row} onClick={() => go(r)}>
                {thumb(r, 'size-12')}
                <span className="min-w-0 flex-1">
                  <span className="block truncate">{r.name}</span>
                  <span className="block text-sm font-normal text-ink-2">
                    {plural(r.exercises.length, 'exercise')}
                  </span>
                </span>
              </button>
            </li>
          ))}
          <li className="mt-1 border-t border-line pt-1">
            <button type="button" className={row} onClick={() => go()}>
              <span className="grid size-12 shrink-0 place-items-center text-ink-2">
                <Plus className="size-5" aria-hidden />
              </span>
              <span>
                <span className="block">Empty workout</span>
                <span className="block text-sm font-normal text-ink-2">Add exercises as you go</span>
              </span>
            </button>
          </li>
        </ul>
      </Dialog>
    ),
  };
}
