import { useDeferredValue, useMemo, useState } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router';
import {
  ChevronLeft,
  ClipboardPlus,
  History as HistoryIcon,
  MoreHorizontal,
  Pencil,
  Search,
  Trash2,
} from 'lucide-react';
import {
  MUSCLES,
  addDays,
  daysFor,
  exerciseVolume,
  formatVolume,
  localDay,
  musclesWorked,
  newId,
  workingSets,
  workoutSchema,
  workoutVolume,
  type Muscle,
  type Routine,
  type Workout,
} from '@perstiva/core';
import { improvements, useData } from '../lib/data';
import { remove, save, update } from '../lib/db';
import { settleProgression } from '../lib/progression';
import {
  RECORD_LABEL,
  SET_TYPE_LABEL,
  cap,
  fmtDay,
  fmtDuration,
  fmtMonth,
  fmtRecord,
  fmtSet,
  fmtTime,
  plural,
} from '../lib/format';
import { DayMap, MuscleList, MuscleThumb } from '../components/MuscleMap';
import { ExerciseCard } from '../components/ExerciseCard';
import { RewardSummary, type RewardSummaryData } from '../components/RewardSummary';
import { WorkoutRow } from '../components/WorkoutCard';
import {
  Button,
  ButtonLink,
  Card,
  Empty,
  IconButton,
  Input,
  Menu,
  PageHeader,
  Segmented,
  Select,
  TextLink,
  Textarea,
  useConfirm,
} from '../ui';
import { toast, toastError } from '../ui/toast';
import { countByWorkout } from './Home';
import { NotFound } from './NotFound';

const PAGE = 40;

export function History() {
  const { history, records, today } = useData();
  const [query, setQuery] = useState('');
  const [muscle, setMuscle] = useState<Muscle | ''>('');
  const [days, setDays] = useState('');
  const [shown, setShown] = useState(PAGE);
  const q = useDeferredValue(query.trim().toLowerCase());
  const counts = useMemo(() => countByWorkout(improvements(records)), [records]);
  const results = useMemo(() => {
    const from = days ? addDays(today, -Number(days)) : '';
    return history.filter(
      (w) =>
        w.localDate >= from &&
        (!muscle || w.exercises.some((e) => e.muscle === muscle)) &&
        (!q ||
          [w.name, w.notes, ...w.exercises.flatMap((e) => [e.name, e.notes])].some((t) =>
            t.toLowerCase().includes(q),
          )),
    );
  }, [history, q, muscle, days, today]);
  const months = useMemo(() => {
    const m = new Map<string, Workout[]>();
    for (const w of results.slice(0, shown))
      m.set(w.localDate.slice(0, 7), [...(m.get(w.localDate.slice(0, 7)) ?? []), w]);
    return [...m];
  }, [results, shown]);

  if (!history.length)
    return (
      <>
        <PageHeader title="History" />
        <Card>
          <Empty
            icon={<HistoryIcon />}
            title="No workouts yet"
            action={
              <ButtonLink to="/" variant="primary">
                Start a workout
              </ButtonLink>
            }
          >
            Every session you finish is kept here exactly as you logged it.
          </Empty>
        </Card>
      </>
    );
  return (
    <>
      <PageHeader title="History" />
      <div className="mb-5 grid grid-cols-2 gap-2 sm:grid-cols-[minmax(0,1fr)_10rem_10rem]">
        <label className="relative col-span-2 sm:col-span-1">
          <span className="sr-only">Search workouts</span>
          <Search className="pointer-events-none absolute top-3.5 left-3 size-4 text-ink-3" aria-hidden />
          <Input
            type="search"
            placeholder="Search names, exercises, notes"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setShown(PAGE);
            }}
            className="pl-9"
          />
        </label>
        <Select aria-label="Period" value={days} onChange={(e) => setDays(e.target.value)}>
          <option value="">Any time</option>
          <option value="30">Last 30 days</option>
          <option value="90">Last 90 days</option>
          <option value="365">Last year</option>
        </Select>
        <Select
          aria-label="Muscle group"
          value={muscle}
          onChange={(e) => setMuscle(e.target.value as Muscle | '')}
        >
          <option value="">All muscles</option>
          {MUSCLES.map((m) => (
            <option key={m} value={m}>
              {cap(m)}
            </option>
          ))}
        </Select>
      </div>
      {!results.length && (
        <Card>
          <Empty
            icon={<Search />}
            title="No matching workouts"
            action={
              <Button
                onClick={() => {
                  setQuery('');
                  setMuscle('');
                  setDays('');
                }}
              >
                Clear filters
              </Button>
            }
          >
            Try a different word or a longer period.
          </Empty>
        </Card>
      )}
      <div className="space-y-6">
        {months.map(([month, list]) => (
          <section key={month}>
            <h2 className="mb-2 text-sm font-medium text-ink-2">{fmtMonth(month, true)}</h2>
            <Card className="divide-y divide-line overflow-hidden">
              {list.map((w) => (
                <WorkoutRow key={w.id} workout={w} records={counts.get(w.id)} />
              ))}
            </Card>
          </section>
        ))}
      </div>
      {results.length > shown && (
        <Button className="mt-6 w-full" onClick={() => setShown(shown + PAGE)}>
          Show older workouts
        </Button>
      )}
    </>
  );
}

export function HistoryDetail() {
  const { id = '' } = useParams();
  const { db, history, records, settings } = useData();
  const navigate = useNavigate();
  const confirm = useConfirm();
  const rewards = (useLocation().state as { rewards?: RewardSummaryData } | null)?.rewards;
  const [draft, setDraft] = useState<Workout | null>(null);
  const [busy, setBusy] = useState(false);
  const w = history.find((x) => x.id === id);
  if (!w) return <NotFound what="workout" />;
  const worked = musclesWorked([w]);
  const own = improvements(records).filter((r) => r.workoutId === id);
  const volume = workoutVolume(w);
  const days = daysFor(w);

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
    const at = new Date().toISOString();
    const r: Routine = {
      id: newId(),
      name: w.name,
      description: '',
      days: [],
      createdAt: at,
      updatedAt: at,
      exercises: w.exercises.map((e) => {
        const working = e.sets.filter((s) => s.type !== 'warmup');
        const reps = working.map((s) => Math.min(100, Math.max(1, s.reps ?? 1)));
        return {
          id: newId(),
          exerciseId: e.exerciseId,
          targetSets: Math.min(20, Math.max(1, working.length)),
          repsMin: e.repsMin ?? Math.min(100, ...reps),
          repsMax: e.repsMax ?? Math.max(1, ...reps),
          restSec: e.restSec,
        };
      }),
    };
    await save(db, 'routine', r);
    await navigate(`/routines/${r.id}`);
  };
  const saveDraft = async () => {
    const cleaned = {
      ...draft!,
      exercises: draft!.exercises
        .map((e) => ({ ...e, sets: e.sets.filter((s) => s.done) }))
        .filter((e) => e.sets.length),
    };
    const parsed = workoutSchema.safeParse(cleaned);
    if (!parsed.success || !workingSets(cleaned)) {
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
      await save(db, 'workout', parsed.data);
      // A different day can complete a week or free up a day's rewards.
      if (parsed.data.localDate !== w.localDate) await settleProgression(db);
      setDraft(null);
      toast('Workout corrected');
    } catch (e) {
      toastError(e);
    } finally {
      setBusy(false);
    }
  };

  if (draft)
    return (
      <div className="mx-auto max-w-2xl">
        <PageHeader title="Correct workout">
          <Button variant="ghost" onClick={() => setDraft(null)}>
            Cancel
          </Button>
          <Button variant="primary" busy={busy} onClick={saveDraft}>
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
              onChange={(localDate) => setDraft((d) => d && { ...d, localDate })}
              options={days.map((d) => ({ value: d, label: fmtDay(d) }))}
            />
            <p className="mt-1.5 text-sm text-ink-2">
              Started {fmtDay(localDay(new Date(w.startedAt)))}, {fmtTime(w.startedAt)}. Your weekly target
              and streak follow the day you pick.
            </p>
          </div>
        )}
        <div className="space-y-3">
          {draft.exercises.map((e) => (
            <ExerciseCard
              key={e.id}
              exercise={e}
              unit={settings.unit}
              title={e.name}
              onChange={(fn) =>
                setDraft((d) => d && { ...d, exercises: d.exercises.map((x) => (x.id === e.id ? fn(x) : x)) })
              }
            />
          ))}
        </div>
      </div>
    );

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
            { label: 'Correct workout', icon: <Pencil />, onSelect: () => setDraft(w) },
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
