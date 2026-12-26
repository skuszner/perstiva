import { useRef, useState } from 'react';
import { useNavigate } from 'react-router';
import {
  addDays,
  finishPast,
  pendingSets,
  startWorkout,
  workingSets,
  workoutSchema,
  type Workout,
} from '@perstiva/core';
import { summariseRewards } from '../components/RewardSummary';
import { WorkoutEditor } from '../components/WorkoutEditor';
import { useData } from '../lib/data';
import { save } from '../lib/db';
import { plural } from '../lib/format';
import { useLeaveGuard } from '../lib/leaveGuard';
import { settleProgression } from '../lib/progression';
import { Button, Field, Input, PageHeader, Select, useConfirm } from '../ui';
import { NumberField } from '../ui/NumberField';
import { toast, toastError } from '../ui/toast';

/** For a session that was never logged at the time. Saved straight to history. */
export function LogPast() {
  const { db, exerciseById, routines, today } = useData();
  const navigate = useNavigate();
  const confirm = useConfirm();
  const { dirtyRef } = useLeaveGuard('This workout hasn’t been saved to your history.');
  const [draft, setDraft] = useState<Workout>(() => startWorkout({ name: '' }));
  const [day, setDay] = useState(() => addDays(today, -1));
  const [time, setTime] = useState('18:00');
  const [minutes, setMinutes] = useState<number | null>(60);
  const [busy, setBusy] = useState(false);
  /** Whether anything below the routine was touched since it was chosen. */
  const editedRef = useRef(false);
  const change = (fn: (w: Workout) => Workout) => {
    dirtyRef.current = true;
    setDraft(fn);
  };

  const choose = async (id: string) => {
    const routine = routines.find((r) => r.id === id);
    if (
      editedRef.current &&
      draft.exercises.length > 0 &&
      !(await confirm({
        title: 'Change routine?',
        body: 'The exercises and sets you’ve entered here will be replaced.',
        confirm: 'Change routine',
      }))
    )
      return;
    editedRef.current = false;
    const given = routines.find((r) => r.id === draft.routineId)?.name ?? '';
    change((w) => {
      const next = startWorkout({ routine, exercises: exerciseById, name: '' });
      // A name they typed themselves stays.
      return { ...next, id: w.id, name: w.name.trim() && w.name !== given ? w.name : next.name };
    });
  };

  const submit = async () => {
    const fail = (message: string) => void toast(message, { tone: 'error' });
    if (!minutes) return fail('Enter how long it took.');
    const now = new Date();
    const done = finishPast({ ...draft, name: draft.name.trim() || 'Workout' }, { day, time, minutes }, now);
    if (!done) return fail('Enter the date and time it started.');
    if (Date.parse(done.completedAt!) > now.getTime())
      return fail('That workout would finish in the future. Check the date, time and length.');
    if (!workingSets(done)) return fail('Tick off at least one working set. Warm-ups alone don’t count.');
    const parsed = workoutSchema.safeParse(done);
    if (!parsed.success) return fail(parsed.error.issues[0]!.message);
    const pending = pendingSets(draft);
    if (
      pending > 0 &&
      !(await confirm({
        title: 'Save without the unticked sets?',
        body: `${plural(pending, 'set isn’t', 'sets aren’t')} ticked off and won’t be saved.`,
        confirm: 'Save workout',
        cancel: 'Keep editing',
      }))
    )
      return;
    setBusy(true);
    try {
      await save(db, 'workout', parsed.data);
      dirtyRef.current = false;
      const rewards = await settleProgression(db);
      await navigate(`/history/${done.id}`, { replace: true, state: { rewards: summariseRewards(rewards) } });
    } catch (e) {
      toastError(e);
      setBusy(false);
    }
  };

  return (
    <div className="mx-auto max-w-2xl">
      <PageHeader title="Log a past workout">
        <Button variant="ghost" onClick={() => navigate('/history')}>
          Cancel
        </Button>
        <Button variant="primary" busy={busy} onClick={submit}>
          Save workout
        </Button>
      </PageHeader>
      <div className="mb-5 grid grid-cols-2 gap-x-3 gap-y-4 sm:grid-cols-3">
        <div className="col-span-2 grid gap-x-3 gap-y-4 sm:col-span-3 sm:grid-cols-2">
          {routines.length > 0 && (
            <Field label="Routine">
              {(a) => (
                <Select {...a} value={draft.routineId ?? ''} onChange={(e) => void choose(e.target.value)}>
                  <option value="">None</option>
                  {routines.map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.name}
                    </option>
                  ))}
                </Select>
              )}
            </Field>
          )}
          <Field label="Name">
            {(a) => (
              <Input
                {...a}
                value={draft.name}
                maxLength={80}
                placeholder="Workout"
                onChange={(e) => {
                  const name = e.target.value;
                  change((w) => ({ ...w, name }));
                }}
              />
            )}
          </Field>
        </div>
        <div className="col-span-2 sm:col-span-1">
          <Field label="Date">
            {(a) => (
              <Input
                {...a}
                type="date"
                max={today}
                value={day}
                className="min-w-0 appearance-none"
                onChange={(e) => setDay(e.target.value)}
              />
            )}
          </Field>
        </div>
        <Field label="Started at">
          {(a) => (
            <Input
              {...a}
              type="time"
              value={time}
              className="min-w-0 appearance-none"
              onChange={(e) => setTime(e.target.value)}
            />
          )}
        </Field>
        <Field label="Length in minutes">
          {(a) => <NumberField {...a} value={minutes} max={1440} className="field" onChange={setMinutes} />}
        </Field>
      </div>
      <p className="mb-4 text-sm text-ink-2">Tick each set you did. Only ticked sets are saved.</p>
      <WorkoutEditor
        workout={draft}
        startedAt={Date.parse(`${day}T${time}`)}
        onChange={(fn) => {
          editedRef.current = true;
          change(fn);
        }}
      />
    </div>
  );
}
