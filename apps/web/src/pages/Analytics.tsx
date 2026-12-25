import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router';
import { ChartColumn, X } from 'lucide-react';
import {
  addDays,
  bucketed,
  byMuscle,
  exerciseHistory,
  formatVolume,
  fromKg,
  formatWeight,
  inRange,
  muscleSummary,
  totals,
  trainedExercises,
  weekOf,
  weeksInRange,
  workoutVolume,
  type Muscle,
  type Workout,
} from '@perstiva/core';
import { improvements, useData } from '../lib/data';
import { cap, fmtDay, fmtDuration, fmtMonth, fmtShort, plural } from '../lib/format';
import { ChartCard } from '../components/ChartCard';
import type { Point } from '../components/charts';
import { BodyMap, MuscleThumb } from '../components/MuscleMap';
import { ExerciseTrend } from '../components/ExerciseTrend';
import { RecordList } from '../components/RecordList';
import {
  Button,
  ButtonLink,
  Card,
  Empty,
  IconButton,
  PageHeader,
  SectionTitle,
  Segmented,
  Select,
  cx,
} from '../ui';

const RANGES = [
  { value: '28', label: '4 weeks' },
  { value: '84', label: '12 weeks' },
  { value: '182', label: '6 months' },
  { value: '364', label: 'Year' },
  { value: 'all', label: 'All' },
] as const;
type Range = (typeof RANGES)[number]['value'];
type Group = 'session' | 'week' | 'month';

export function Analytics() {
  const {
    history,
    records,
    settings: { unit },
    today,
    exerciseById,
  } = useData();
  const [range, setRange] = useState<Range>('84');
  const [group, setGroup] = useState<Group | null>(null);
  const [picked, setPicked] = useState('');
  const [allRecords, setAllRecords] = useState(false);
  const first = history.at(-1)?.localDate ?? today;
  const from = range === 'all' ? first : weekOf(addDays(today, -(Number(range) - 7)));
  const ws = useMemo(() => inRange(history, from, today), [history, from, today]);
  const trained = useMemo(() => trainedExercises(ws), [ws]);
  const exerciseId = trained.some((e) => e.id === picked) ? picked : trained[0]?.id;

  useEffect(() => {
    if (location.hash === '#records') document.getElementById('records')?.scrollIntoView();
  }, []);

  if (!history.length)
    return (
      <>
        <PageHeader title="Analytics" />
        <Card>
          <Empty
            icon={<ChartColumn />}
            title="Nothing to chart yet"
            action={
              <ButtonLink to="/" variant="primary">
                Start a workout
              </ButtonLink>
            }
          >
            Finish a workout or two and your strength, volume and consistency will show up here.
          </Empty>
        </Card>
      </>
    );

  const long = weeksInRange(from, today).length > 30;
  const by: Group = group ?? (long ? 'month' : 'week');
  const bucketBy = by === 'month' || (by === 'session' && long) ? 'month' : 'week';
  const buckets = bucketed(ws, bucketBy, from, today);
  const label = (key: string) =>
    bucketBy === 'month' ? `${fmtMonth(key)} ${key.slice(2, 4)}` : fmtShort(key);
  const volume: Point[] =
    by === 'session'
      ? [...ws].reverse().map((w) => ({
          key: w.id,
          label: fmtShort(w.localDate),
          value: Math.round(fromKg(workoutVolume(w), unit)),
          detail: w.name,
        }))
      : buckets.map((b) => ({
          key: b.key,
          label: label(b.key),
          value: Math.round(fromKg(b.volumeKg, unit)),
          detail: plural(b.workouts, 'workout'),
        }));
  const frequency: Point[] = buckets.map((b) => ({
    key: b.key,
    label: label(b.key),
    value: b.workouts,
    detail: plural(b.sets, 'set'),
  }));
  const sum = totals(ws);
  const name = trained.find((e) => e.id === exerciseId)?.name ?? '';
  const shown =
    exerciseById.get(exerciseId ?? '') ??
    history.flatMap((w) => w.exercises).find((e) => e.exerciseId === exerciseId);
  const tracking = shown?.tracking ?? 'weight';
  const recs = improvements(records).filter((r) => r.day >= from);

  return (
    <>
      <PageHeader title="Analytics" />
      <div className="mb-4">
        <Segmented
          label="Period"
          value={range}
          onChange={(r) => {
            setRange(r);
            setGroup(null);
          }}
          options={[...RANGES]}
        />
      </div>
      {!ws.length ? (
        <Card>
          <Empty
            icon={<ChartColumn />}
            title="No workouts in this period"
            action={<Button onClick={() => setRange('all')}>Show everything</Button>}
          >
            Choose a longer period to see earlier training.
          </Empty>
        </Card>
      ) : (
        <div className="grid grid-cols-[minmax(0,1fr)] gap-4">
          <Card className="grid grid-cols-2 gap-4 p-4 sm:grid-cols-4 sm:p-5">
            {[
              ['Workouts', String(sum.workouts)],
              ['Volume', `${formatVolume(sum.volumeKg, unit)} ${unit}`],
              ['Working sets', sum.sets.toLocaleString('en')],
              ['Average session', fmtDuration(sum.durationSec / sum.workouts)],
            ].map(([k, v]) => (
              <div key={k}>
                <p className="text-sm text-ink-2">{k}</p>
                <p className="text-xl font-semibold tracking-tight">{v}</p>
              </div>
            ))}
          </Card>
          <section>
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <h2 className="flex items-center gap-2 font-semibold">
                {shown && <MuscleThumb {...shown} size="size-11" />}Strength
              </h2>
              <Select
                aria-label="Exercise"
                className="w-full sm:w-72"
                value={exerciseId}
                onChange={(e) => setPicked(e.target.value)}
              >
                {trained.map((e) => (
                  <option key={e.id} value={e.id}>
                    {e.name} ({e.sessions})
                  </option>
                ))}
              </Select>
            </div>
            {exerciseId && (
              <ExerciseTrend exercise={{ name, tracking }} points={exerciseHistory(ws, exerciseId)} />
            )}
          </section>
          <div className="grid gap-4 lg:grid-cols-2">
            <ChartCard
              kind="bar"
              title="Volume"
              note={`Weight × reps, in ${unit}`}
              data={volume}
              name="Volume"
              format={(n) => `${n.toLocaleString('en')} ${unit}`}
              empty="Only bodyweight work in this period, so there’s no weight to add up."
              controls={
                <Segmented
                  label="Group by"
                  value={by}
                  onChange={setGroup}
                  options={[
                    { value: 'session', label: 'Workout' },
                    { value: 'week', label: 'Week' },
                    { value: 'month', label: 'Month' },
                  ]}
                />
              }
            />
            <ChartCard
              kind="bar"
              title={bucketBy === 'month' ? 'Workouts per month' : 'Workouts per week'}
              data={frequency}
              name="Workouts"
              format={(n) => plural(n, 'workout')}
              empty="No workouts in this period."
            />
            <Muscles ws={ws} />
            <Activity />
          </div>
          <section id="records" className="scroll-mt-4">
            <Card className="overflow-hidden">
              <div className="px-4 pt-4 sm:px-5">
                <SectionTitle
                  action={<span className="text-sm text-ink-2">{plural(recs.length, 'record')}</span>}
                >
                  Personal records
                </SectionTitle>
              </div>
              {recs.length ? (
                <div className="border-t border-line">
                  <RecordList records={allRecords ? recs : recs.slice(0, 8)} />
                  {recs.length > 8 && !allRecords && (
                    <Button
                      variant="ghost"
                      className="w-full rounded-none border-t border-line"
                      onClick={() => setAllRecords(true)}
                    >
                      Show all {recs.length}
                    </Button>
                  )}
                </div>
              ) : (
                <p className="px-5 pb-5 text-sm text-ink-2">
                  No records in this period. The first time you log an exercise sets a baseline; beating it
                  counts as a record.
                </p>
              )}
            </Card>
          </section>
        </div>
      )}
    </>
  );
}

function Muscles({ ws }: { ws: Workout[] }) {
  const rows = useMemo(() => byMuscle(ws), [ws]);
  const {
    settings: { unit },
  } = useData();
  const [metric, setMetric] = useState<'sets' | 'volume'>('sets');
  const [selected, setSelected] = useState<Muscle | null>(null);
  /** The row that opened a muscle, so the keyboard goes there and back. Taps on the body leave it alone. */
  const [row, setRow] = useState<Muscle | null>(null);
  const value = (r: (typeof rows)[number]) => (metric === 'sets' ? r.sets : r.volumeKg);
  const sorted = rows.filter((r) => value(r) > 0).sort((a, b) => value(b) - value(a));
  const max = Math.max(1, ...sorted.map(value));
  return (
    <Card className="p-4 sm:p-5">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="font-semibold">Muscle groups</h2>
          <p className="text-sm text-ink-2">By main muscle worked. Stronger colour means more.</p>
        </div>
        <Segmented
          label="Measure"
          value={metric}
          onChange={setMetric}
          options={[
            { value: 'sets', label: 'Sets' },
            { value: 'volume', label: 'Volume' },
          ]}
        />
      </div>
      <div className="mb-4">
        <BodyMap
          values={sorted.map((r) => ({ muscle: r.muscle, value: value(r) }))}
          selected={selected}
          onSelect={(m) => {
            setSelected(m);
            setRow(null);
          }}
        />
      </div>
      {selected && (
        <MuscleDetail
          key={selected}
          muscle={selected}
          ws={ws}
          focus={!!row}
          onClose={() => setSelected(null)}
        />
      )}
      <ul className="-mx-2" hidden={!!selected}>
        {sorted.map((r) => (
          <li key={r.muscle}>
            <button
              type="button"
              ref={(el) => {
                if (el && !selected && row === r.muscle) el.focus({ preventScroll: true });
              }}
              onClick={() => {
                setSelected(r.muscle);
                setRow(r.muscle);
              }}
              title={`${plural(r.sets, 'set')}, ${formatVolume(r.volumeKg, unit)} ${unit}`}
              className="grid w-full grid-cols-[5.5rem_minmax(0,1fr)] items-center gap-3 rounded-lg px-2 py-1.5 text-left text-sm transition-colors hover:bg-raised"
            >
              <span>{cap(r.muscle)}</span>
              <span className="flex items-center gap-2">
                <span
                  className="h-4 rounded-r bg-chart"
                  style={{ width: `calc((100% - 5rem) * ${value(r) / max})`, minWidth: 3 }}
                />
                <span className="whitespace-nowrap text-ink-2 tabular-nums">
                  {metric === 'sets' ? r.sets : `${formatVolume(r.volumeKg, unit)} ${unit}`}
                </span>
              </span>
            </button>
          </li>
        ))}
      </ul>
    </Card>
  );
}

/** Takes the place of the bars while a muscle is picked. */
function MuscleDetail({
  muscle,
  ws,
  focus,
  onClose,
}: {
  muscle: Muscle;
  ws: Workout[];
  focus: boolean;
  onClose: () => void;
}) {
  const {
    history,
    bests,
    exerciseById,
    today,
    settings: { unit },
  } = useData();
  const now = muscleSummary(ws, muscle);
  const ever = muscleSummary(history, muscle);
  const lifts = (now.lifts.length ? now : ever).lifts.slice(0, 3);
  const best = (id: string) => {
    const b = bests.get(id);
    if (!b) return '';
    return b.weight > 0
      ? `${formatWeight(b.weight, unit)} ${unit}`
      : plural(Math.max(0, ...b.repsAt.values()), 'rep');
  };
  return (
    <section aria-label={cap(muscle)} className="animate-rise rounded-xl border border-line p-3 pl-4">
      <div className="flex items-start justify-between gap-2">
        <div className="pt-0.5">
          <h3 className="font-semibold">{cap(muscle)}</h3>
          <p className="text-sm text-ink-2">
            {ever.lastDay ? `Last trained ${fmtDay(ever.lastDay, today)}` : 'Not trained directly yet'}
          </p>
        </div>
        <IconButton label="Back to all muscles" autoFocus={focus} onClick={onClose}>
          <X className="size-5" />
        </IconButton>
      </div>
      <dl className="mt-2 grid grid-cols-3 gap-2">
        {[
          ['Sets', now.sets.toLocaleString('en')],
          ['Volume', now.volumeKg ? `${formatVolume(now.volumeKg, unit)} ${unit}` : '–'],
          ['Helped in', plural(now.helped, 'set')],
        ].map(([k, v]) => (
          <div key={k}>
            <dt className="text-xs text-ink-2">{k}</dt>
            <dd className="font-semibold tabular-nums">{v}</dd>
          </div>
        ))}
      </dl>
      {lifts.length > 0 && (
        <>
          <p className="mt-3 flex justify-between border-t border-line pt-3 text-xs text-ink-2">
            <span>Main lifts</span>
            <span>Your best</span>
          </p>
          <ul>
            {lifts.map((l) => (
              <li key={l.id} className="flex items-center justify-between gap-3 py-1.5 text-sm">
                {exerciseById.has(l.id) ? (
                  <Link to={`/exercises/${l.id}`} className="min-w-0 truncate font-medium hover:underline">
                    {l.name}
                  </Link>
                ) : (
                  <span className="min-w-0 truncate font-medium">{l.name}</span>
                )}
                <span className="shrink-0 tabular-nums">{best(l.id)}</span>
              </li>
            ))}
          </ul>
        </>
      )}
      <ButtonLink to={`/exercises?muscle=${muscle}`} className="mt-3 w-full">
        See {muscle} exercises
      </ButtonLink>
    </section>
  );
}

function Activity() {
  const { history, today } = useData();
  const weeks = weeksInRange(addDays(weekOf(today), -7 * 25), today);
  const count = new Map<string, number>();
  for (const w of history) count.set(w.localDate, (count.get(w.localDate) ?? 0) + 1);
  const days = weeks.reduce(
    (t, w) => t + Array.from({ length: 7 }, (_, i) => count.has(addDays(w, i))).filter(Boolean).length,
    0,
  );
  return (
    <Card className="p-4 sm:p-5">
      <h2 className="font-semibold">Training days</h2>
      <p className="mb-4 text-sm text-ink-2">{plural(days, 'day')} in the last 26 weeks</p>
      <div
        role="img"
        aria-label={`Calendar of training days: ${days} in the last 26 weeks`}
        className="grid auto-cols-fr grid-flow-col grid-rows-[1rem_repeat(7,minmax(0,1fr))] gap-[3px]"
      >
        {weeks.flatMap((w, wi) => [
          <span key={`${w}m`} className="overflow-visible text-xs leading-4 whitespace-nowrap text-ink-3">
            {(wi === 0 || w.slice(5, 7) !== weeks[wi - 1]!.slice(5, 7)) &&
            (wi === 0 ? weeks[2]!.slice(5, 7) === w.slice(5, 7) : wi < 24)
              ? fmtMonth(w)
              : ''}
          </span>,
          ...Array.from({ length: 7 }, (_, i) => {
            const d = addDays(w, i);
            const n = count.get(d) ?? 0;
            return (
              <span
                key={d}
                title={d <= today ? `${fmtShort(d)}: ${n ? plural(n, 'workout') : 'no workout'}` : undefined}
                className={cx(
                  'aspect-square rounded-[3px]',
                  d > today ? 'invisible' : n ? 'bg-chart' : 'bg-raised',
                )}
              />
            );
          }),
        ])}
      </div>
    </Card>
  );
}
