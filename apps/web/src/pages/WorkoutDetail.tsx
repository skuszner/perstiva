import { useState } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router';
import { ChevronLeft, ClipboardPlus, MoreHorizontal, Pencil, Trash2 } from 'lucide-react';
import {
  daysFor,
  exerciseVolume,
  formatVolume,
  localDay,
  musclesWorked,
  onlyDone,
  routineFromWorkout,
  workingSets,
  workoutSchema,
  workoutVolume,
  type Workout,
} from '@perstiva/core';
import { improvements, useData } from '../lib/data';
import { remove, save, saveEdit, update } from '../lib/db';
import { useLeaveGuard } from '../lib/leaveGuard';
import { settleProgression } from '../lib/progression';
import {
  RECORD_LABEL,
  SET_TYPE_LABEL,
  fmtDay,
  fmtDuration,
  fmtRecord,
  fmtSet,
  fmtTime,
  plural,
} from '../lib/format';
import { DayMap, MuscleList, MuscleThumb } from '../components/MuscleMap';
import { RewardSummary, type RewardSummaryData } from '../components/RewardSummary';
import { WorkoutEditor } from '../components/WorkoutEditor';
import { Button, Card, IconButton, Menu, PageHeader, Segmented, TextLink, Textarea, useConfirm } from '../ui';
import { toast, toastError } from '../ui/toast';
import { NotFound } from './NotFound';

export function WorkoutDetail() {
  const { id = '' } = useParams();
  const { db, history, records, settings } = useData();
  const navigate = useNavigate();
  const confirm = useConfirm();
  const rewards = (useLocation().state as { rewards?: RewardSummaryData } | null)?.rewards;
  const [correcting, setCorrecting] = useState(false);
  const w = history.find((x) => x.id === id);
  if (!w) return <NotFound what="workout" />;
  const worked = musclesWorked([w]);
  const own = improvements(records).filter((r) => r.workoutId === id);
  const volume = workoutVolume(w);

  const del = async () => {
    if (
      !(await confirm({
        title: 'Delete this workout?',
        body: 'It disappears from your history, charts and records. XP and achievements you’ve already earned stay.',
        confirm: 'Delete workout',
        danger: true,
      }))
    )
      return;
    await remove(db, 'workout', id);
    await navigate('/history', { replace: true });
    toast('Workout deleted', {
      action: { label: 'Undo', run: () => void save(db, 'workout', w).catch(toastError) },
    });
  };
  const saveAsRoutine = async () => {
    const r = routineFromWorkout(w);
    await save(db, 'routine', r);
    await navigate(`/routines/${r.id}`);
  };
  if (correcting) return <CorrectWorkout workout={w} onClose={() => setCorrecting(false)} />;
  return (
    <div className="mx-auto max-w-3xl">
      <PageHeader
        title={w.name}
        back={
          <Link
            to="/history"
            className="mb-1 -ml-1 inline-flex items-center text-sm text-ink-2 hover:text-ink"
          >
            <ChevronLeft className="size-4" />
            History
          </Link>
        }
      >
        <Menu
          trigger={
            <IconButton label="Workout options">
              <MoreHorizontal className="size-5" />
            </IconButton>
          }
          items={[
            { label: 'Correct workout', icon: <Pencil />, onSelect: () => setCorrecting(true) },
            {
              label: 'Save as routine',
              icon: <ClipboardPlus />,
              onSelect: () => void saveAsRoutine().catch(toastError),
            },
            { label: 'Delete', icon: <Trash2 />, danger: true, onSelect: () => void del().catch(toastError) },
          ]}
        />
      </PageHeader>
      <p className="-mt-4 mb-5 text-ink-2">
        {fmtDay(w.localDate)}, {fmtTime(w.startedAt)}
      </p>
      {rewards && <RewardSummary data={rewards} />}
      <Card className="mb-4 grid grid-cols-3 divide-x divide-line py-4 text-center">
        <Stat label="Duration" value={fmtDuration(w.durationSec ?? 0)} />
        <Stat label="Working sets" value={String(workingSets(w))} />
        <Stat
          label="Volume"
          value={volume ? `${formatVolume(volume, settings.unit)} ${settings.unit}` : '–'}
        />
      </Card>
      <Card className="mb-4 flex items-center gap-4 p-4 sm:gap-8 sm:p-5">
        <DayMap worked={worked} />
        <div className="min-w-0 flex-1">
          <MuscleList worked={worked} />
        </div>
      </Card>
      {own.length > 0 && (
        <Card className="mb-4 bg-brass-soft p-4 sm:p-5">
          <h2 className="mb-2 cast text-xl text-brass">{plural(own.length, 'record')} in this workout</h2>
          <ul className="space-y-1">
            {own.map((r) => (
              <li key={r.id} className="flex flex-wrap justify-between gap-x-4">
                <span>
                  {r.exerciseName} <span className="text-ink-2">· {RECORD_LABEL[r.kind]}</span>
                </span>
                <span className="font-medium tabular-nums">{fmtRecord(r, settings.unit)}</span>
              </li>
            ))}
          </ul>
        </Card>
      )}
      <div className="space-y-3">
        {w.exercises.map((e) => {
          let n = 0;
          const v = exerciseVolume(e);
          return (
            <Card key={e.id} className="p-4 sm:p-5">
              <div className="mb-2 flex items-center gap-3">
                <MuscleThumb {...e} size="size-11" />
                <h2 className="min-w-0 flex-1 truncate">
                  <TextLink to={`/exercises/${e.exerciseId}`} className="text-base font-semibold text-ink">
                    {e.name}
                  </TextLink>
                </h2>
                {v > 0 && (
                  <span className="shrink-0 text-sm text-ink-2 tabular-nums">
                    {formatVolume(v, settings.unit)} {settings.unit}
                  </span>
                )}
              </div>
              {e.notes && <p className="mb-2 text-sm whitespace-pre-line text-ink-2">{e.notes}</p>}
              <ol>
                {e.sets.map((s) => (
                  <li key={s.id} className="flex gap-4 py-1 tabular-nums">
                    <span className="w-20 text-ink-2">{s.type === 'warmup' ? 'Warm-up' : `Set ${++n}`}</span>
                    <span className="font-medium">
                      {fmtSet(s, settings.unit, e.tracking === 'bodyweight')}
                    </span>
                    {(s.type === 'drop' || s.type === 'failure') && (
                      <span className="text-sm text-brass">{SET_TYPE_LABEL[s.type]}</span>
                    )}
                  </li>
                ))}
              </ol>
            </Card>
          );
        })}
      </div>
      <NotesEditor
        key={w.id}
        notes={w.notes}
        onSave={(notes) =>
          update(db, 'workout', id, (x) => ({ ...x, notes })).then(() => toast('Notes saved'))
        }
      />
    </div>
  );
}

function CorrectWorkout({ workout: w, onClose }: { workout: Workout; onClose: () => void }) {
  const { db } = useData();
  const [before] = useState(w);
  const [draft, setDraft] = useState(w);
  const { dirtyRef, mayLeave } = useLeaveGuard('Your corrections to this workout will be lost.');
  const change = (fn: (w: Workout) => Workout) => {
    dirtyRef.current = true;
    setDraft(fn);
  };
  const [busy, setBusy] = useState(false);
  const days = daysFor(w);
  const submit = async () => {
    const parsed = workoutSchema.safeParse(onlyDone(draft));
    if (!parsed.success || !workingSets(parsed.data)) {
      toast(
        parsed.success
          ? 'Keep at least one working set, or delete the workout instead.'
          : parsed.error.issues[0]!.message,
        { tone: 'error' },
      );
      return;
    }
    setBusy(true);
    try {
      await saveEdit(db, 'workout', before, parsed.data);
      dirtyRef.current = false;
      // A different day can complete a week or free up a day's rewards.
      if (parsed.data.localDate !== before.localDate) await settleProgression(db);
      toast('Workout corrected');
      onClose();
    } catch (e) {
      toastError(e);
      setBusy(false);
    }
  };
  return (
    <div className="mx-auto max-w-2xl">
      <PageHeader title="Correct workout">
        <Button variant="ghost" onClick={() => void mayLeave().then((ok) => ok && onClose())}>
          Cancel
        </Button>
        <Button variant="primary" busy={busy} onClick={submit}>
          Save changes
        </Button>
      </PageHeader>
      <p className="mb-4 text-sm text-ink-2">
        Fix anything you mistyped. Only ticked sets are kept, and your records update to match.
      </p>
      {days.length > 1 && (
        <div className="mb-5">
          <h2 className="mb-1.5 text-sm font-medium">Counts towards</h2>
          <Segmented
            label="Counts towards"
            value={draft.localDate}
            onChange={(localDate) => change((d) => ({ ...d, localDate }))}
            options={days.map((d) => ({ value: d, label: fmtDay(d) }))}
          />
          <p className="mt-1.5 text-sm text-ink-2">
            Started {fmtDay(localDay(new Date(w.startedAt)))}, {fmtTime(w.startedAt)}. Your weekly target and
            streak follow the day you pick.
          </p>
        </div>
      )}
      <WorkoutEditor workout={draft} startedAt={Date.parse(w.startedAt)} onChange={change} />
    </div>
  );
}

const Stat = ({ label, value }: { label: string; value: string }) => (
  <div className="px-2">
    <p className="text-sm text-ink-2">{label}</p>
    <p className="cast text-2xl">{value}</p>
  </div>
);

function NotesEditor({ notes, onSave }: { notes: string; onSave: (n: string) => Promise<unknown> }) {
  const [text, setText] = useState(notes);
  return (
    <div className="mt-4">
      <label htmlFor="notes" className="mb-1.5 block text-sm font-medium">
        Notes
      </label>
      <Textarea
        id="notes"
        value={text}
        maxLength={4000}
        placeholder="How did it go?"
        onChange={(e) => setText(e.target.value)}
      />
      {text !== notes && (
        <Button className="mt-2" variant="primary" onClick={() => void onSave(text).catch(toastError)}>
          Save notes
        </Button>
      )}
    </div>
  );
}
