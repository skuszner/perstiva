import { useState } from 'react';
import {
  CATEGORIES,
  EQUIPMENT,
  MUSCLES,
  exerciseSchema,
  newId,
  type Exercise,
  type Muscle,
} from '@perstiva/core';
import { cap } from '../lib/format';
import { useData } from '../lib/data';
import { save, saveEdit } from '../lib/db';
import { MuscleMap } from './MuscleMap';
import { Button, Dialog, Field, Input, Segmented, Select, Textarea, cx } from '../ui';
import { toast, toastError } from '../ui/toast';

const blank = (name: string): Exercise => {
  const at = new Date().toISOString();
  return {
    id: newId(),
    name,
    description: '',
    muscle: 'chest',
    secondary: [],
    equipment: 'barbell',
    category: 'compound',
    tracking: 'weight',
    imageUrl: null,
    createdAt: at,
    updatedAt: at,
  };
};

export function ExerciseForm({
  exercise,
  initialName = '',
  onClose,
  onSaved,
}: {
  exercise?: Exercise;
  initialName?: string;
  onClose: () => void;
  onSaved?: (e: Exercise) => void;
}) {
  const { db, exercises } = useData();
  const [before] = useState(exercise);
  const [draft, setDraft] = useState(() => exercise ?? blank(initialName));
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const set = (patch: Partial<Exercise>) => setDraft((d) => ({ ...d, ...patch }));

  const submit = async () => {
    const parsed = exerciseSchema.safeParse({ ...draft, imageUrl: draft.imageUrl?.trim() || null });
    if (!parsed.success) {
      setErrors(Object.fromEntries(parsed.error.issues.map((i) => [i.path[0], i.message])));
      return;
    }
    const e = parsed.data;
    if (
      exercises.some(
        (x) => x.id !== e.id && x.name.toLowerCase() === e.name.toLowerCase() && x.equipment === e.equipment,
      )
    ) {
      setErrors({ name: 'You already have an exercise with this name and equipment' });
      return;
    }
    setBusy(true);
    try {
      await (before ? saveEdit(db, 'exercise', before, e) : save(db, 'exercise', e));
      toast(exercise ? 'Exercise updated' : `${e.name} added`);
      onSaved?.(e);
      onClose();
    } catch (x) {
      toastError(x);
      setBusy(false);
    }
  };

  return (
    <Dialog
      open
      onClose={onClose}
      title={exercise ? 'Edit exercise' : 'New exercise'}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button variant="primary" busy={busy} onClick={submit}>
            {exercise ? 'Save changes' : 'Create exercise'}
          </Button>
        </>
      }
    >
      <form
        className="space-y-4"
        onSubmit={(e) => {
          e.preventDefault();
          void submit();
        }}
      >
        <Field label="Name" error={errors.name}>
          {(a) => (
            <Input {...a} value={draft.name} maxLength={80} onChange={(e) => set({ name: e.target.value })} />
          )}
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Main muscle">
            {(a) => (
              <Select
                {...a}
                value={draft.muscle}
                onChange={(e) => {
                  const muscle = e.target.value as Muscle;
                  set({ muscle, secondary: draft.secondary.filter((m) => m !== muscle) });
                }}
              >
                {MUSCLES.map((m) => (
                  <option key={m} value={m}>
                    {cap(m)}
                  </option>
                ))}
              </Select>
            )}
          </Field>
          <Field label="Equipment">
            {(a) => (
              <Select
                {...a}
                value={draft.equipment}
                onChange={(e) => set({ equipment: e.target.value as Exercise['equipment'] })}
              >
                {EQUIPMENT.map((m) => (
                  <option key={m} value={m}>
                    {cap(m)}
                  </option>
                ))}
              </Select>
            )}
          </Field>
        </div>
        <fieldset>
          <legend className="mb-1.5 text-sm font-medium">Also works</legend>
          <div className="flex flex-wrap gap-1.5">
            {MUSCLES.filter((m) => m !== draft.muscle).map((m) => {
              const on = draft.secondary.includes(m);
              return (
                <Chip
                  key={m}
                  on={on}
                  onClick={() =>
                    set({ secondary: on ? draft.secondary.filter((x) => x !== m) : [...draft.secondary, m] })
                  }
                >
                  {cap(m)}
                </Chip>
              );
            })}
          </div>
        </fieldset>
        <MuscleMap
          muscle={draft.muscle}
          secondary={draft.secondary}
          className="rounded-xl border border-line p-4"
        />
        <div className="flex flex-wrap gap-x-6 gap-y-4">
          <div>
            <p className="mb-1.5 text-sm font-medium">Type</p>
            <Segmented
              label="Type"
              value={draft.category}
              onChange={(category) => set({ category })}
              options={CATEGORIES.map((c) => ({ value: c, label: cap(c) }))}
            />
          </div>
          <div>
            <p className="mb-1.5 text-sm font-medium">Load</p>
            <Segmented
              label="Load"
              value={draft.tracking}
              onChange={(tracking) => set({ tracking })}
              options={[
                { value: 'weight', label: 'Weight' },
                { value: 'bodyweight', label: 'Bodyweight' },
              ]}
            />
          </div>
        </div>
        <Field label="Instructions (optional)" error={errors.description}>
          {(a) => (
            <Textarea
              {...a}
              value={draft.description}
              maxLength={2000}
              onChange={(e) => set({ description: e.target.value })}
            />
          )}
        </Field>
        <Field label="Image link (optional)" error={errors.imageUrl}>
          {(a) => (
            <Input
              {...a}
              type="url"
              placeholder="https://"
              value={draft.imageUrl ?? ''}
              onChange={(e) => set({ imageUrl: e.target.value })}
            />
          )}
        </Field>
        <button type="submit" hidden />
      </form>
    </Dialog>
  );
}

export const Chip = ({ on, onClick, children }: { on: boolean; onClick: () => void; children: string }) => (
  <button
    type="button"
    aria-pressed={on}
    onClick={onClick}
    className={cx(
      'h-9 rounded-full border px-3 text-sm whitespace-nowrap transition-colors',
      on
        ? 'border-accent bg-accent-soft font-medium text-accent-text'
        : 'border-line text-ink-2 hover:bg-raised',
    )}
  >
    {children}
  </button>
);
