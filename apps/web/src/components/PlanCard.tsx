import { useState } from 'react';
import { Plus, X } from 'lucide-react';
import {
  LIMITS,
  cycleSlots,
  cycleTarget,
  moveItem,
  musclesPlanned,
  newId,
  weekdayOf,
  withCycle,
  type Cycle,
  type Routine,
} from '@perstiva/core';
import { useData } from '../lib/data';
import { save } from '../lib/db';
import { plural } from '../lib/format';
import { usePlan } from '../lib/plan';
import { settleProgression } from '../lib/progression';
import { Button, Card, Dialog, IconButton, SectionTitle, cx } from '../ui';
import { toast, toastError } from '../ui/toast';
import { DAY_NAMES } from '../pages/RoutineEditor';
import { WorkedThumb } from './MuscleMap';
import { SortableList } from './SortableList';

/** The cycle in order, with the slot that comes next picked out. */
export function CycleStrip({ cycle, className }: { cycle: Cycle; className?: string }) {
  return (
    <ol aria-label="Your cycle" className={cx('flex flex-wrap gap-1.5', className)}>
      {cycle.slots.map((r, i) => {
        const current = i === cycle.position;
        return (
          <li
            key={i}
            aria-current={current ? 'step' : undefined}
            className={cx(
              'max-w-40 truncate rounded-full border px-2.5 py-0.5 text-sm',
              current
                ? 'border-accent bg-accent-soft font-medium text-accent-text'
                : 'border-line text-ink-2',
            )}
          >
            {r ? r.name : 'Rest'}
          </li>
        );
      })}
    </ol>
  );
}

/** Chooses what comes next: a cycle that repeats at its own length, or fixed weekdays set on each routine. */
export function PlanCard() {
  const { routines, today } = useData();
  const { cycle } = usePlan();
  const [editing, setEditing] = useState(false);
  const weekdays = !cycle && routines.some((r) => r.days.length);

  return (
    <Card className="mb-4 p-4 sm:p-5">
      <SectionTitle
        action={
          <Button size="sm" onClick={() => setEditing(true)}>
            {cycle ? 'Edit cycle' : weekdays ? 'Use a cycle instead' : 'Set up a cycle'}
          </Button>
        }
      >
        Your plan
      </SectionTitle>
      {cycle ? (
        <>
          <CycleStrip cycle={cycle} />
          <p className="mt-3 max-w-prose text-sm text-ink-2">
            Repeats in this order, whatever day of the week it is. Miss a day and it waits for you.
          </p>
        </>
      ) : weekdays ? (
        <ol className="grid gap-x-4 sm:grid-cols-7 sm:gap-2">
          {DAY_NAMES.map((d, i) => {
            const list = routines.filter((r) => r.days.includes(i));
            return (
              <li
                key={d}
                className={cx(
                  'flex items-baseline gap-3 border-line py-1.5 max-sm:not-last:border-b sm:block sm:rounded-lg sm:bg-raised sm:p-2.5',
                  !list.length && 'max-sm:hidden',
                )}
              >
                <span
                  className={cx(
                    'w-10 shrink-0 text-xs',
                    weekdayOf(today) === i ? 'font-semibold text-accent-text' : 'text-ink-3',
                  )}
                >
                  {d.slice(0, 3)}
                </span>
                <span className="block min-w-0 text-sm font-medium break-words sm:mt-1">
                  {list.map((r) => r.name).join(', ') || <span className="font-normal text-ink-3">Rest</span>}
                </span>
              </li>
            );
          })}
        </ol>
      ) : (
        <p className="max-w-prose text-sm text-ink-2">
          Put your routines in a repeating order, such as push, pull, legs, rest, and your calendar shows
          what’s next. Training on set weekdays? Choose them when you edit a routine.
        </p>
      )}
      {editing && <CycleEditor onClose={() => setEditing(false)} />}
    </Card>
  );
}

interface Slot {
  id: string;
  routine: Routine | null;
}
const slot = (routine: Routine | null): Slot => ({ id: newId(), routine });

function CycleEditor({ onClose }: { onClose: () => void }) {
  const { db, exerciseById, routines, settings, today } = useData();
  const existing = cycleSlots(settings, routines);
  const [slots, setSlots] = useState<Slot[]>(() =>
    (existing.length ? existing : [...routines.slice(0, 7), null]).map(slot),
  );
  const [busy, setBusy] = useState(false);
  const valid = slots.some((s) => s.routine);
  const full = slots.length >= LIMITS.maxCycle;
  const name = (s: Slot) => s.routine?.name ?? 'Rest day';

  const store = async (cycle: (string | null)[]) => {
    setBusy(true);
    try {
      // The streak target comes from the cycle, so nobody has to translate it into weeks.
      await save(db, 'settings', withCycle(settings, cycle, today));
      await settleProgression(db);
      toast(cycle.length ? 'Cycle saved' : 'Cycle turned off');
      onClose();
    } catch (e) {
      toastError(e);
      setBusy(false);
    }
  };

  return (
    <Dialog
      open
      onClose={onClose}
      title="Repeating cycle"
      footer={
        <>
          {existing.length > 0 && (
            <Button variant="ghost" className="mr-auto" disabled={busy} onClick={() => void store([])}>
              Turn off
            </Button>
          )}
          <Button
            variant="primary"
            busy={busy}
            disabled={!valid}
            onClick={() => void store(slots.map((s) => s.routine?.id ?? null))}
          >
            Save cycle
          </Button>
        </>
      }
    >
      <p className="mb-3 text-sm text-ink-2">Put your days in order. After the last one it starts again.</p>
      <SortableList
        className="space-y-1.5"
        items={slots}
        label={name}
        onMove={(from, to) => setSlots((l) => moveItem(l, from, to))}
      >
        {(s, i, handle) => (
          <div className="flex items-center gap-1 rounded-lg border border-line bg-surface">
            {handle}
            <span className="w-6 text-sm text-ink-3 tabular-nums">{i + 1}</span>
            {s.routine && (
              <WorkedThumb worked={musclesPlanned(s.routine.exercises, exerciseById)} size="mr-1.5 size-10" />
            )}
            <span className={cx('min-w-0 flex-1 truncate', !s.routine && 'text-ink-2')}>{name(s)}</span>
            <IconButton
              label={`Remove day ${i + 1}, ${name(s)}`}
              onClick={() => setSlots((l) => l.filter((x) => x.id !== s.id))}
            >
              <X className="size-4" />
            </IconButton>
          </div>
        )}
      </SortableList>
      <div role="group" aria-label="Add a day" className="mt-3 flex flex-wrap gap-2">
        {[...routines, null].map((r) => (
          <Button
            key={r?.id ?? 'rest'}
            size="sm"
            disabled={full}
            aria-label={`Add ${r?.name ?? 'rest day'}`}
            onClick={() => setSlots((l) => [...l, slot(r)])}
          >
            <Plus className="size-4" />
            {r?.name ?? 'Rest day'}
          </Button>
        ))}
      </div>
      {valid && (
        <p className="mt-4 border-t border-line pt-4 text-sm text-ink-2">
          Following this means at least {plural(cycleTarget(slots.map((s) => s.routine)), 'training day')} in
          any week, so that becomes your streak target. You can change it on the Progression page.
        </p>
      )}
    </Dialog>
  );
}
