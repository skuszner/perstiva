import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router';
import {
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  Dumbbell,
  MoreHorizontal,
  Pause,
  Play,
  Plus,
  Repeat2,
  StickyNote,
  Timer,
  Trash2,
} from 'lucide-react';
import {
  exerciseLike,
  finish,
  isWorkingSet,
  mapExercise,
  moveItem,
  pause,
  pendingSets,
  resume,
  toWorkoutExercise,
  type Exercise,
  type Workout,
  type WorkoutExercise,
} from '@perstiva/core';
import { useActiveWorkout, useData } from '../lib/data';
import { remove, update } from '../lib/db';
import { REST_OPTIONS, fmtRest, plural } from '../lib/format';
import { settleProgression } from '../lib/progression';
import { startRest, stopRest } from '../lib/restTimer';
import { ElapsedTime } from '../components/ElapsedTime';
import { ExercisePicker } from '../components/ExerciseBrowser';
import { ExerciseCard } from '../components/ExerciseCard';
import { MuscleThumb } from '../components/MuscleMap';
import { RestBar } from '../components/RestBar';
import { summariseRewards } from '../components/RewardSummary';
import { SortableList } from '../components/SortableList';
import {
  Button,
  ButtonLink,
  Card,
  Dialog,
  Empty,
  Field,
  IconButton,
  Input,
  Menu,
  TextLink,
  Textarea,
  useConfirm,
} from '../ui';
import { toast, toastError } from '../ui/toast';

/** Keeps the phone awake mid-session. Browsers release the lock when hidden, so it's re-requested. */
function useWakeLock(on: boolean) {
  useEffect(() => {
    if (!on || !navigator.wakeLock) return;
    let lock: WakeLockSentinel | undefined;
    let stopped = false;
    const get = () => {
      if (document.visibilityState !== 'visible') return;
      navigator.wakeLock.request('screen').then(
        (l) => {
          if (stopped) void l.release();
          else lock = l;
        },
        () => {},
      );
    };
    get();
    document.addEventListener('visibilitychange', get);
    return () => {
      stopped = true;
      document.removeEventListener('visibilitychange', get);
      void lock?.release();
    };
  }, [on]);
}

/** Where you'd scrolled to, so looking something up on another page doesn't lose your place. */
let place = { workout: '', y: 0 };
function useKeepPlace(workout: string) {
  useLayoutEffect(() => {
    if (place.workout === workout) window.scrollTo(0, place.y);
    const note = () => {
      place = { workout, y: window.scrollY };
    };
    window.addEventListener('scroll', note, { passive: true });
    return () => window.removeEventListener('scroll', note);
  }, [workout]);
}

export function ActiveWorkoutPage() {
  const w = useActiveWorkout();
  if (w === undefined) return null;
  if (w === null)
    return (
      <Card>
        <Empty
          icon={<Dumbbell />}
          title="No workout in progress"
          action={
            <ButtonLink to="/" variant="primary">
              Choose a workout
            </ButtonLink>
          }
        >
          Start one from the home page or from any routine.
        </Empty>
      </Card>
    );
  return <Logger key={w.id} workout={w} />;
}

function Logger({ workout: w }: { workout: Workout }) {
  const { db, settings, previous, bests } = useData();
  const navigate = useNavigate();
  const confirm = useConfirm();
  const [picking, setPicking] = useState<null | 'add' | { replace: string }>(null);
  const [reordering, setReordering] = useState(false);
  const [finishing, setFinishing] = useState(false);
  const [notes, setNotes] = useState(w.notes !== '');
  const [restFor, setRestFor] = useState<string | null>(null);
  useWakeLock(!w.pausedAt);
  useKeepPlace(w.id);

  const change = (fn: (w: Workout) => Workout) =>
    void update(db, 'workout', w.id, fn).catch(() =>
      toast('That change couldn’t be saved. Your device may be out of storage.', { tone: 'error' }),
    );
  const add = (list: Exercise[]) =>
    change((x) => ({
      ...x,
      exercises: [...x.exercises, ...list.map((e) => exerciseLike(e, previous.get(e.id)))],
    }));
  const replace = (id: string, [e]: Exercise[]) =>
    e &&
    change((x) =>
      mapExercise(x, id, (old) => ({
        ...toWorkoutExercise(e, {
          sets: old.sets.length,
          repsMin: old.repsMin,
          repsMax: old.repsMax,
          restSec: old.restSec,
        }),
        id: old.id,
      })),
    );
  const drop = (e: WorkoutExercise, at: number) => {
    change((x) => ({ ...x, exercises: x.exercises.filter((y) => y.id !== e.id) }));
    toast(`${e.name} removed`, {
      action: {
        label: 'Undo',
        run: () => change((x) => ({ ...x, exercises: x.exercises.toSpliced(at, 0, e) })),
      },
    });
  };

  const cancel = async () => {
    const logged = w.exercises.some((e) => e.sets.some((s) => s.done));
    if (
      logged &&
      !(await confirm({
        title: 'Discard this workout?',
        body: 'The sets you’ve logged in this session will be deleted.',
        confirm: 'Discard workout',
        cancel: 'Keep training',
        danger: true,
      }))
    )
      return;
    stopRest();
    await remove(db, 'workout', w.id);
    await navigate('/', { replace: true });
  };

  const done = w.exercises.reduce((n, e) => n + e.sets.filter((s) => s.done).length, 0);
  const total = done + pendingSets(w);
  const restTarget = w.exercises.find((e) => e.id === restFor);

  return (
    <div className="mx-auto max-w-2xl pb-32">
      <header className="sticky top-0 z-20 -mx-4 mb-4 border-b border-line bg-bg/95 px-4 pt-[env(safe-area-inset-top)] backdrop-blur sm:-mx-6 sm:px-6">
        <div className="flex items-center gap-1 py-2">
          <div className="min-w-0 flex-1">
            <NameInput value={w.name} onChange={(name) => change((x) => ({ ...x, name }))} />
            <p className="text-sm text-ink-2 tabular-nums">
              <ElapsedTime workout={w} />
              {total > 0 && ` · ${done} of ${plural(total, 'set')}`}
            </p>
          </div>
          <IconButton
            label={w.pausedAt ? 'Resume workout' : 'Pause workout'}
            onClick={() => change(w.pausedAt ? resume : pause)}
          >
            {w.pausedAt ? <Play className="size-5" /> : <Pause className="size-5" />}
          </IconButton>
          <Menu
            trigger={
              <IconButton label="Workout options">
                <MoreHorizontal className="size-5" />
              </IconButton>
            }
            items={[
              !notes && { label: 'Add workout notes', icon: <StickyNote />, onSelect: () => setNotes(true) },
              {
                label: 'Reorder exercises',
                icon: <ArrowUpDown />,
                onSelect: () => setReordering(true),
                disabled: w.exercises.length < 2,
              },
              {
                label: 'Discard workout',
                icon: <Trash2 />,
                danger: true,
                onSelect: () => void cancel().catch(toastError),
              },
            ]}
          />
          <Button variant="primary" className="ml-1" onClick={() => setFinishing(true)}>
            Finish
          </Button>
        </div>
      </header>

      {w.pausedAt && (
        <div className="mb-4 flex animate-rise items-center justify-between gap-3 rounded-xl bg-brass-soft px-4 py-3">
          <p>
            <span className="font-semibold text-brass">Paused.</span> The clock is stopped.
          </p>
          <Button size="sm" onClick={() => change(resume)}>
            Resume
          </Button>
        </div>
      )}
      {notes && (
        <Textarea
          aria-label="Workout notes"
          placeholder="Notes about this session"
          maxLength={4000}
          rows={2}
          defaultValue={w.notes}
          className="mb-4"
          onChange={(e) => {
            const v = e.target.value;
            change((x) => ({ ...x, notes: v }));
          }}
        />
      )}

      <div className="space-y-3">
        {w.exercises.map((e, i) => (
          <ExerciseCard
            key={e.id}
            exercise={e}
            unit={settings.unit}
            previous={previous.get(e.exerciseId)}
            bests={bests.get(e.exerciseId)}
            title={
              <TextLink className="text-base font-semibold text-ink" to={`/exercises/${e.exerciseId}`}>
                {e.name}
              </TextLink>
            }
            onChange={(fn) => change((x) => mapExercise(x, e.id, fn))}
            onSetDone={() => {
              if (w.pausedAt) change(resume);
              if (settings.autoRest) startRest(e.restSec ?? settings.defaultRestSec, e.name);
            }}
            onSetRemoved={(s, at) => {
              if (s.done)
                toast('Set removed', {
                  action: {
                    label: 'Undo',
                    run: () =>
                      change((x) =>
                        mapExercise(x, e.id, (y) => ({ ...y, sets: y.sets.toSpliced(at, 0, s) })),
                      ),
                  },
                });
            }}
            menu={[
              {
                label: 'Start rest timer',
                icon: <Timer />,
                onSelect: () => startRest(e.restSec || settings.defaultRestSec || 90, e.name),
              },
              {
                label: `Rest time: ${fmtRest(e.restSec ?? settings.defaultRestSec)}`,
                icon: <Timer />,
                onSelect: () => setRestFor(e.id),
              },
              {
                label: 'Move up',
                icon: <ArrowUp />,
                disabled: i === 0,
                onSelect: () => change((x) => ({ ...x, exercises: moveItem(x.exercises, i, i - 1) })),
              },
              {
                label: 'Move down',
                icon: <ArrowDown />,
                disabled: i === w.exercises.length - 1,
                onSelect: () => change((x) => ({ ...x, exercises: moveItem(x.exercises, i, i + 1) })),
              },
              !e.sets.some((s) => s.done) && {
                label: 'Swap exercise',
                icon: <Repeat2 />,
                onSelect: () => setPicking({ replace: e.id }),
              },
              { label: 'Remove exercise', icon: <Trash2 />, danger: true, onSelect: () => drop(e, i) },
            ]}
          />
        ))}
      </div>
      {w.exercises.length === 0 ? (
        <Card>
          <Empty
            icon={<Dumbbell />}
            title="What are you training?"
            action={
              <Button variant="primary" onClick={() => setPicking('add')}>
                <Plus className="size-4" />
                Add exercises
              </Button>
            }
          >
            Pick as many as you like. You can add more at any point.
          </Empty>
        </Card>
      ) : (
        <Button className="mt-3 w-full" onClick={() => setPicking('add')}>
          <Plus className="size-4" />
          Add exercises
        </Button>
      )}

      <div className="fixed inset-x-0 bottom-0 z-30 mx-auto max-w-2xl pr-[calc(env(safe-area-inset-right)+12px)] pb-[calc(env(safe-area-inset-bottom)+92px)] pl-[calc(env(safe-area-inset-left)+12px)] wide:left-60 wide:pb-3">
        <RestBar />
      </div>

      {picking && (
        <ExercisePicker
          single={picking !== 'add'}
          title={picking === 'add' ? undefined : 'Swap exercise'}
          onClose={() => setPicking(null)}
          onPick={(l) => (picking === 'add' ? add(l) : replace(picking.replace, l))}
        />
      )}
      <Dialog
        open={reordering}
        onClose={() => setReordering(false)}
        title="Reorder exercises"
        footer={
          <Button variant="primary" onClick={() => setReordering(false)}>
            Done
          </Button>
        }
      >
        <SortableList
          className="space-y-1.5"
          items={w.exercises}
          label={(e) => e.name}
          onMove={(from, to) => change((x) => ({ ...x, exercises: moveItem(x.exercises, from, to) }))}
        >
          {(e, _i, handle) => (
            <div className="flex items-center gap-2 rounded-lg border border-line bg-surface pr-4">
              {handle}
              <MuscleThumb {...e} size="size-10" />
              <span className="truncate">{e.name}</span>
            </div>
          )}
        </SortableList>
      </Dialog>
      <Dialog open={!!restTarget} onClose={() => setRestFor(null)} title="Rest between sets">
        <div className="grid grid-cols-4 gap-2">
          {REST_OPTIONS.map((s) => (
            <Button
              key={s}
              variant={s === (restTarget?.restSec ?? settings.defaultRestSec) ? 'primary' : 'secondary'}
              onClick={() => {
                change((x) => mapExercise(x, restFor!, (e) => ({ ...e, restSec: s })));
                setRestFor(null);
              }}
            >
              {fmtRest(s)}
            </Button>
          ))}
        </div>
      </Dialog>
      {finishing && (
        <FinishDialog
          workout={w}
          onClose={() => setFinishing(false)}
          onDiscard={() => {
            setFinishing(false);
            void cancel().catch(toastError);
          }}
        />
      )}
    </div>
  );
}

function NameInput({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  const [text, setText] = useState(value);
  /** What to go back to if it's left empty. */
  const nameRef = useRef(value);
  return (
    <input
      aria-label="Workout name"
      value={text}
      maxLength={80}
      onFocus={() => {
        nameRef.current = value;
      }}
      // Saved as it's typed: tapping Finish doesn't always take the focus away first.
      onChange={(e) => {
        setText(e.target.value);
        const t = e.target.value.trim();
        if (t) onChange(t);
      }}
      onBlur={() => {
        if (text.trim()) return;
        setText(nameRef.current);
        onChange(nameRef.current);
      }}
      onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
      className="w-full truncate rounded bg-transparent cast text-xl uppercase outline-none focus:bg-surface"
    />
  );
}

function FinishDialog({
  workout: w,
  onClose,
  onDiscard,
}: {
  workout: Workout;
  onClose: () => void;
  onDiscard: () => void;
}) {
  const { db } = useData();
  const navigate = useNavigate();
  const [name, setName] = useState(w.name);
  const [notes, setNotes] = useState(w.notes);
  const [busy, setBusy] = useState(false);
  const submitted = useRef(false);
  const pending = pendingSets(w);
  const anything = w.exercises.some((e) => e.sets.some(isWorkingSet));

  const submit = async () => {
    if (submitted.current) return; // a double tap must not finish twice
    submitted.current = true;
    setBusy(true);
    try {
      await update(db, 'workout', w.id, (x) => finish({ ...x, name: name.trim() || x.name, notes }));
      stopRest();
      const rewards = await settleProgression(db);
      await navigate(`/history/${w.id}`, { replace: true, state: { rewards: summariseRewards(rewards) } });
    } catch (e) {
      toastError(e);
      submitted.current = false;
      setBusy(false);
    }
  };

  if (!anything)
    return (
      <Dialog
        open
        onClose={onClose}
        title="Nothing logged yet"
        footer={
          <>
            <Button variant="danger" onClick={onDiscard}>
              Discard workout
            </Button>
            <Button variant="primary" onClick={onClose}>
              Keep training
            </Button>
          </>
        }
      >
        <p className="text-ink-2">
          Tick off at least one working set to save this workout. Warm-ups alone don’t count.
        </p>
      </Dialog>
    );
  return (
    <Dialog
      open
      onClose={onClose}
      title="Finish workout"
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Keep training
          </Button>
          <Button variant="primary" busy={busy} onClick={submit}>
            Save workout
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        {pending > 0 && (
          <p className="rounded-lg bg-brass-soft px-4 py-2.5 text-sm">
            {plural(pending, 'set isn’t', 'sets aren’t')} ticked off and won’t be saved.
          </p>
        )}
        <Field label="Name">
          {(a) => <Input {...a} value={name} maxLength={80} onChange={(e) => setName(e.target.value)} />}
        </Field>
        <Field label="Notes (optional)">
          {(a) => (
            <Textarea
              {...a}
              value={notes}
              maxLength={4000}
              placeholder="How did it go?"
              onChange={(e) => setNotes(e.target.value)}
            />
          )}
        </Field>
      </div>
    </Dialog>
  );
}
