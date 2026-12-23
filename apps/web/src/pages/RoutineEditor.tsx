import { useEffect, useRef, useState } from 'react';
import { useBlocker, useNavigate, useParams } from 'react-router';
import { Plus, X } from 'lucide-react';
import {
  moveItem,
  musclesPlanned,
  newId,
  routineSchema,
  type Exercise,
  type Routine,
  type RoutineExercise,
} from '@perstiva/core';
import { useData } from '../lib/data';
import { save } from '../lib/db';
import { fmtRest } from '../lib/format';
import { ExercisePicker } from '../components/ExerciseBrowser';
import { Chip } from '../components/ExerciseForm';
import { DayMap, MuscleList, MuscleThumb } from '../components/MuscleMap';
import { SortableList } from '../components/SortableList';
import {
  Button,
  Card,
  Empty,
  Field,
  IconButton,
  Input,
  PageHeader,
  Select,
  Textarea,
  useConfirm,
} from '../ui';
import { NumberField } from '../ui/NumberField';
import { toast, toastError } from '../ui/toast';
import { NotFound } from './NotFound';

export const DAY_NAMES = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
export const REST_OPTIONS = [0, 30, 45, 60, 75, 90, 120, 150, 180, 210, 240, 300, 420, 600];

export function RoutineEditorPage() {
  const { id } = useParams();
  const { routines } = useData();
  const existing = routines.find((r) => r.id === id);
  if (id && !existing) return <NotFound what="routine" />;
  return <Editor key={id ?? 'new'} existing={existing} />;
}

function Editor({ existing }: { existing?: Routine }) {
  const { db, exerciseById, settings } = useData();
  const navigate = useNavigate();
  const confirm = useConfirm();
  const [draft, setDraft] = useState<Routine>(() => {
    const at = new Date().toISOString();
    return (
      existing ?? {
        id: newId(),
        name: '',
        description: '',
        days: [],
        exercises: [],
        createdAt: at,
        updatedAt: at,
      }
    );
  });
  const worked = musclesPlanned(draft.exercises, exerciseById);
  const [picking, setPicking] = useState(false);
  const [error, setError] = useState<{ name?: string; other?: string }>({});
  const [busy, setBusy] = useState(false);
  const dirty = useRef(false);
  const set = (fn: (r: Routine) => Partial<Routine>) => {
    dirty.current = true;
    setDraft((r) => ({ ...r, ...fn(r) }));
  };
  const setExercise = (eid: string, patch: Partial<RoutineExercise>) =>
    set((r) => ({ exercises: r.exercises.map((e) => (e.id === eid ? { ...e, ...patch } : e)) }));
  const add = (list: Exercise[]) =>
    set((r) => ({
      exercises: [
        ...r.exercises,
        ...list.map((e) => ({
          id: newId(),
          exerciseId: e.id,
          targetSets: 3,
          repsMin: e.category === 'compound' ? 6 : 10,
          repsMax: e.category === 'compound' ? 10 : 15,
          restSec: null,
        })),
      ],
    }));

  const blocker = useBlocker(
    ({ currentLocation, nextLocation }) =>
      dirty.current && currentLocation.pathname !== nextLocation.pathname,
  );
  useEffect(() => {
    if (blocker.state !== 'blocked') return;
    void confirm({
      title: 'Leave without saving?',
      body: 'Your changes to this routine will be lost.',
      confirm: 'Discard changes',
      cancel: 'Keep editing',
      danger: true,
    }).then((ok) => (ok ? blocker.proceed() : blocker.reset()));
  }, [blocker, confirm]);
  useEffect(() => {
    const warn = (e: BeforeUnloadEvent) => {
      if (dirty.current) e.preventDefault();
    };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, []);

  const submit = async () => {
    const parsed = routineSchema.safeParse(draft);
    if (!parsed.success) {
      const i = parsed.error.issues[0]!;
      setError(
        i.path[0] === 'name'
          ? { name: i.message }
          : {
              other:
                i.path[0] === 'exercises'
                  ? 'Check the sets and rep ranges: each needs a value, with the lower rep number first.'
                  : i.message,
            },
      );
      return;
    }
    if (!parsed.data.exercises.length) {
      setError({ other: 'Add at least one exercise.' });
      return;
    }
    setBusy(true);
    try {
      await save(db, 'routine', parsed.data);
      dirty.current = false;
      toast(existing ? 'Routine saved' : `${parsed.data.name} created`);
      await navigate('/routines');
    } catch (e) {
      toastError(e);
      setBusy(false);
    }
  };

  return (
    <>
      <PageHeader title={existing ? 'Edit routine' : 'New routine'}>
        <Button variant="ghost" onClick={() => navigate('/routines')}>
          Cancel
        </Button>
        <Button variant="primary" busy={busy} onClick={submit}>
          Save routine
        </Button>
      </PageHeader>
      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_20rem] lg:items-start">
        <Card className="space-y-4 p-4 sm:p-5 lg:order-2">
          <Field label="Name" error={error.name}>
            {(a) => (
              <Input
                {...a}
                value={draft.name}
                maxLength={80}
                placeholder="Push Day"
                onChange={(e) => {
                  const name = e.target.value;
                  setError({});
                  set(() => ({ name }));
                }}
              />
            )}
          </Field>
          <div>
            <p className="mb-1.5 text-sm font-medium">Fixed weekdays (optional)</p>
            {settings.cycle.length > 0 ? (
              <p className="text-sm text-ink-2">
                You’re following a repeating cycle, so weekdays aren’t used. Change that under Your plan on
                the Routines page.
              </p>
            ) : (
              <div className="flex flex-wrap gap-1.5">
                {DAY_NAMES.map((d, i) => (
                  <Chip
                    key={d}
                    on={draft.days.includes(i)}
                    onClick={() =>
                      set((r) => ({
                        days: r.days.includes(i) ? r.days.filter((x) => x !== i) : [...r.days, i].sort(),
                      }))
                    }
                  >
                    {d.slice(0, 3)}
                  </Chip>
                ))}
              </div>
            )}
          </div>
          <Field label="Description (optional)">
            {(a) => (
              <Textarea
                {...a}
                rows={2}
                maxLength={1000}
                value={draft.description}
                onChange={(e) => {
                  const description = e.target.value;
                  set(() => ({ description }));
                }}
              />
            )}
          </Field>
          {worked.main.length > 0 && (
            <div className="border-t border-line pt-4">
              <p className="mb-3 text-sm font-medium">What it trains</p>
              <div className="flex items-center gap-3">
                <DayMap worked={worked} verb="Trains" size="h-28" />
                <div className="min-w-0 flex-1">
                  <MuscleList worked={worked} />
                </div>
              </div>
            </div>
          )}
        </Card>
        <div className="min-w-0">
          {error.other && (
            <p role="alert" className="mb-3 rounded-lg bg-danger-soft px-4 py-2.5 text-sm text-danger">
              {error.other}
            </p>
          )}
          {draft.exercises.length === 0 ? (
            <Card>
              <Empty
                icon={<Plus />}
                title="Add your first exercise"
                action={
                  <Button variant="primary" onClick={() => setPicking(true)}>
                    Choose exercises
                  </Button>
                }
              >
                Set how many sets and reps to aim for. You can always do more or less on the day.
              </Empty>
            </Card>
          ) : (
            <>
              <SortableList
                className="space-y-2"
                items={draft.exercises}
                label={(e) => exerciseById.get(e.exerciseId)?.name ?? 'exercise'}
                onMove={(from, to) => set((r) => ({ exercises: moveItem(r.exercises, from, to) }))}
              >
                {(e, _i, handle) => {
                  const exercise = exerciseById.get(e.exerciseId);
                  const name = exercise?.name ?? 'Deleted exercise';
                  const cell = 'field h-10 px-1 text-center';
                  return (
                    <Card className="p-3">
                      <div className="mb-1.5 flex items-center gap-1.5">
                        {handle}
                        {exercise && <MuscleThumb {...exercise} size="size-11" />}
                        <h2 className="min-w-0 flex-1 truncate font-medium">{name}</h2>
                        <IconButton
                          label={`Remove ${name}`}
                          onClick={() =>
                            set((r) => ({ exercises: r.exercises.filter((x) => x.id !== e.id) }))
                          }
                        >
                          <X className="size-4" />
                        </IconButton>
                      </div>
                      <div className="grid grid-cols-[3.5rem_minmax(0,1fr)_6.5rem] gap-3 pl-1 sm:grid-cols-[4rem_10rem_8rem] sm:pl-9">
                        <label className="text-xs text-ink-2">
                          Sets
                          <NumberField
                            className={cell}
                            max={20}
                            value={e.targetSets}
                            onChange={(v) => setExercise(e.id, { targetSets: v ?? 0 })}
                          />
                        </label>
                        <div className="text-xs text-ink-2">
                          Reps
                          <div className="flex items-center gap-1.5">
                            <NumberField
                              aria-label={`${name} lowest reps`}
                              className={cell}
                              max={100}
                              value={e.repsMin}
                              onChange={(v) => setExercise(e.id, { repsMin: v ?? 0 })}
                            />
                            <span>to</span>
                            <NumberField
                              aria-label={`${name} highest reps`}
                              className={cell}
                              max={100}
                              value={e.repsMax}
                              onChange={(v) => setExercise(e.id, { repsMax: v ?? 0 })}
                            />
                          </div>
                        </div>
                        <label className="text-xs text-ink-2">
                          Rest
                          <Select
                            className="h-10 px-2"
                            value={e.restSec ?? ''}
                            onChange={(x) =>
                              setExercise(e.id, {
                                restSec: x.target.value === '' ? null : Number(x.target.value),
                              })
                            }
                          >
                            <option value="">Default</option>
                            {[...new Set([...REST_OPTIONS, ...(e.restSec !== null ? [e.restSec] : [])])]
                              .sort((a, b) => a - b)
                              .map((s) => (
                                <option key={s} value={s}>
                                  {fmtRest(s)}
                                </option>
                              ))}
                          </Select>
                        </label>
                      </div>
                    </Card>
                  );
                }}
              </SortableList>
              <Button className="mt-3 w-full" onClick={() => setPicking(true)}>
                <Plus className="size-4" />
                Add exercises
              </Button>
            </>
          )}
        </div>
      </div>
      {picking && <ExercisePicker onClose={() => setPicking(false)} onPick={add} />}
    </>
  );
}
