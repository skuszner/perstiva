import { Link } from 'react-router';
import { Flame, Play, Trophy } from 'lucide-react';
import {
  ACHIEVEMENTS,
  ROUTINE_TEMPLATES,
  achievementById,
  addDays,
  bucketed,
  daysBetween,
  formatVolume,
  musclesPlanned,
  totals,
  weekOf,
} from '@perstiva/core';
import { routineFromTemplate, useStartWorkout } from '../lib/actions';
import { improvements, useActiveWorkout, useData } from '../lib/data';
import { save } from '../lib/db';
import { fmtDay, fmtShort, plural } from '../lib/format';
import { usePlan } from '../lib/plan';
import { Wordmark } from '../components/Brand';
import { ElapsedTime } from '../components/ElapsedTime';
import { AchievementBadge, RankEmblem } from '../components/Emblems';
import { GuestNotice } from '../components/GuestNotice';
import { RankWarning } from '../components/RankDecay';
import { BigPlate, Disc } from '../components/Plates';
import { RankProgress } from '../components/RankProgress';
import { RecordList } from '../components/RecordList';
import { DayMap, WorkedThumb } from '../components/MuscleMap';
import { MonthCalendar } from '../components/MonthCalendar';
import { CycleStrip } from '../components/PlanCard';
import { WorkoutRow } from '../components/WorkoutCard';
import { Button, ButtonLink, Card, PageHeader, SectionTitle, TextLink, cx } from '../ui';
import { toast, toastError } from '../ui/toast';

export function Home() {
  const { history, records, settings, today } = useData();
  const recordCounts = countByWorkout(improvements(records));
  const recent = improvements(records).slice(0, 4);
  const all = totals(history);

  return (
    <>
      <Wordmark className="mb-4 md:hidden" />
      <PageHeader
        title={new Date(`${today}T12:00:00`).toLocaleDateString('en-GB', {
          weekday: 'long',
          day: 'numeric',
          month: 'long',
        })}
      />
      <div className="grid gap-4 lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)] lg:items-start">
        <div className="grid min-w-0 grid-cols-[minmax(0,1fr)] gap-4">
          <StartPanel />
          <GuestNotice />
          <Card className="p-4 sm:p-5">
            <MonthCalendar />
          </Card>
          {history.length > 0 && (
            <Card className="overflow-hidden">
              <div className="px-4 pt-4 sm:px-5">
                <SectionTitle action={<TextLink to="/history">All workouts</TextLink>}>
                  Recent workouts
                </SectionTitle>
              </div>
              <div className="divide-y divide-line border-t border-line">
                {history.slice(0, 4).map((w) => (
                  <WorkoutRow key={w.id} workout={w} records={recordCounts.get(w.id)} />
                ))}
              </div>
            </Card>
          )}
        </div>

        <div className="grid min-w-0 grid-cols-[minmax(0,1fr)] gap-4">
          <StandingCard />
          {history.length > 0 && (
            <Card className="p-4 sm:p-5">
              <dl className="grid grid-cols-2 gap-4">
                <div>
                  <dt className="text-sm text-ink-2">Workouts</dt>
                  <dd className="cast text-3xl">{all.workouts.toLocaleString('en')}</dd>
                </div>
                <div>
                  <dt className="text-sm text-ink-2">Total volume</dt>
                  <dd className="cast text-3xl">
                    {formatVolume(all.volumeKg, settings.unit)}{' '}
                    <span className="text-base font-medium text-ink-2">{settings.unit}</span>
                  </dd>
                </div>
              </dl>
              <FrequencyBars />
            </Card>
          )}
          {recent.length > 0 && (
            <Card className="overflow-hidden">
              <div className="px-4 pt-4 sm:px-5">
                <SectionTitle action={<TextLink to="/analytics#records">All records</TextLink>}>
                  Latest records
                </SectionTitle>
              </div>
              <div className="border-t border-line">
                <RecordList records={recent} />
              </div>
            </Card>
          )}
        </div>
      </div>
    </>
  );
}

export function countByWorkout(records: { workoutId: string }[]): Map<string, number> {
  const m = new Map<string, number>();
  for (const r of records) m.set(r.workoutId, (m.get(r.workoutId) ?? 0) + 1);
  return m;
}

function StartPanel() {
  const { db, exerciseById, routines, history, today } = useData();
  const active = useActiveWorkout();
  const start = useStartWorkout();
  const plan = usePlan();

  if (active)
    return (
      <Card data-theme="dark" className="hero p-4 sm:p-5">
        <p className="text-sm text-ink-2">
          {active.pausedAt ? 'Paused' : 'In progress'} · <ElapsedTime workout={active} />
        </p>
        <h2 className="mt-1 mb-4 cast text-4xl leading-none break-words uppercase">{active.name}</h2>
        <ButtonLink to="/workout" variant="primary" size="lg" className="w-full sm:w-auto">
          Continue workout
        </ButtonLink>
      </Card>
    );

  if (!routines.length)
    return (
      <Card data-theme="dark" className="hero p-4 sm:p-5">
        <h2 className="cast text-3xl uppercase">
          {history.length ? 'Build a routine' : 'Start with a routine'}
        </h2>
        <p className="mt-1 mb-4 max-w-prose text-ink-2">
          A routine is a session you repeat. Take one of these and change it however you like, or start empty
          and add exercises as you go.
        </p>
        <ul className="grid gap-2 sm:grid-cols-2">
          {ROUTINE_TEMPLATES.map((t) => (
            <li key={t.name}>
              <button
                type="button"
                className="flex h-full w-full items-center gap-3 rounded-lg border border-line px-4 py-3 text-left transition-colors hover:bg-raised"
                onClick={() =>
                  save(db, 'routine', routineFromTemplate(t)).then(
                    () => toast(`${t.name} added to your routines`),
                    toastError,
                  )
                }
              >
                <WorkedThumb worked={musclesPlanned(routineFromTemplate(t).exercises, exerciseById)} />
                <span>
                  <span className="block font-medium">{t.name}</span>
                  <span className="block text-sm text-ink-2">{t.description}</span>
                </span>
              </button>
            </li>
          ))}
        </ul>
        <div className="mt-4 flex flex-wrap gap-2">
          <Button variant="primary" onClick={() => start().catch(toastError)}>
            <Play className="size-4" />
            Start an empty workout
          </Button>
          <ButtonLink to="/routines/new" variant="ghost">
            Make my own routine
          </ButtonLink>
        </div>
      </Card>
    );

  const doneToday = new Set(history.filter((w) => w.localDate === today).map((w) => w.routineId));
  const lastUsed = new Map<string, string>();
  for (const w of history)
    if (w.routineId && !lastUsed.has(w.routineId)) lastUsed.set(w.routineId, w.localDate);
  const { cycle } = plan;
  const todays = plan.on(today);
  const planned = todays === 'rest' ? [] : todays.filter((r) => !doneToday.has(r.id));
  // Without a plan for today, offer whatever has waited longest.
  const byAge = [...routines].sort((a, b) =>
    (lastUsed.get(a.id) ?? '').localeCompare(lastUsed.get(b.id) ?? ''),
  );
  const next = cycle?.next.routine ?? planned[0] ?? byAge.find((r) => !doneToday.has(r.id)) ?? byAge[0]!;
  const others = byAge.filter((r) => r.id !== next.id).slice(0, 4);
  const last = lastUsed.get(next.id);
  const wait = cycle ? daysBetween(today, cycle.next.day) : 0;
  const status = !cycle
    ? null
    : !wait
      ? 'Next in your cycle'
      : `${cycle.from > today ? 'Done for today' : 'Rest day'}. Next is ${wait === 1 ? 'tomorrow' : fmtDay(cycle.next.day)}`;

  return (
    <Card data-theme="dark" className="hero p-4 sm:p-5">
      <div className="mb-5 flex items-center justify-between gap-4">
        <div className="min-w-0">
          <p className="text-sm text-ink-2">
            {status ??
              (planned.length
                ? 'Planned for today'
                : last
                  ? `Last done ${fmtDay(last, today).replace(/^(Today|Yesterday)$/, (d) => d.toLowerCase())}`
                  : 'Ready when you are')}
          </p>
          <h2 className="mt-1.5 cast text-[2.5rem] leading-[0.95] break-words uppercase sm:text-5xl">
            {next.name}
          </h2>
          <p className="mt-2 text-sm text-ink-2">
            {plural(next.exercises.length, 'exercise')} ·{' '}
            {plural(
              next.exercises.reduce((t, e) => t + e.targetSets, 0),
              'set',
            )}
          </p>
        </div>
        <div className="relative shrink-0 sm:mr-10 sm:py-4">
          <BigPlate className="absolute top-1/2 left-1/2 -z-10 size-60 max-w-none -translate-1/2 sm:size-72" />
          <DayMap worked={musclesPlanned(next.exercises, exerciseById)} verb="Trains" size="h-28 sm:h-34" />
        </div>
      </div>
      <div className="flex flex-wrap gap-x-2 gap-y-3.5">
        <Button
          variant="primary"
          size="lg"
          className="flex-1 sm:flex-none"
          onClick={() => start(next).catch(toastError)}
        >
          <Play className="size-4" />
          Start {next.name}
        </Button>
        <Button size="lg" onClick={() => start().catch(toastError)}>
          Empty workout
        </Button>
      </div>
      {cycle ? (
        <CycleStrip cycle={cycle} className="mt-4" />
      ) : (
        routines.length > 1 &&
        !routines.some((r) => r.days.length) && (
          <p className="mt-4 text-sm text-ink-2">
            Rotating through these? <TextLink to="/routines">Set up a repeating cycle</TextLink>
          </p>
        )
      )}
      {others.length > 0 && (
        <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-line pt-4">
          <span className="text-sm text-ink-2">Or start</span>
          {others.map((r) => (
            <Button key={r.id} size="sm" onClick={() => start(r).catch(toastError)}>
              {r.name}
            </Button>
          ))}
        </div>
      )}
    </Card>
  );
}

function StandingCard() {
  const {
    standing: { level, rank, streak },
    unlocks,
  } = useData();
  const latest = unlocks.flatMap((u) => achievementById.get(u.id) ?? []).slice(0, 3);
  return (
    <Card className="p-4 sm:p-5">
      <Link to="/progression" className="group flex items-center gap-4">
        <RankEmblem rank={rank} className="size-14" />
        <span className="min-w-0 flex-1">
          <span className="flex items-baseline justify-between gap-2">
            <span className="font-semibold group-hover:underline">{rank.name}</span>
            <span className="text-sm text-ink-2">Level {level.level}</span>
          </span>
          <RankProgress rank={rank} />
        </span>
      </Link>
      <RankWarning className="mt-4" />
      <div className="mt-4 border-t border-line pt-4">
        {streak.thisWeek.target ? (
          <div className="flex items-center gap-2">
            <Flame className={cx('size-5', streak.current ? 'text-brass' : 'text-ink-3')} aria-hidden />
            <p className="min-w-0 flex-1">
              <span className="font-semibold">{plural(streak.current, 'week')}</span>{' '}
              <span className="text-ink-2">
                {streak.current ? 'in a row on target' : 'yet. Hit this week’s target to start a streak'}
              </span>
              <span className="block text-sm text-ink-2">
                {streak.thisWeek.days} of {plural(streak.thisWeek.target, 'day')} this week
                {streak.thisWeek.status === 'rest' && ' · rest week'}
              </span>
            </p>
            <span aria-hidden className="flex gap-1 self-center">
              {Array.from({ length: streak.thisWeek.target }, (_, i) => (
                <Disc
                  key={i}
                  on={i < streak.thisWeek.days}
                  className={streak.thisWeek.target! > 4 ? 'size-4' : 'size-6'}
                />
              ))}
            </span>
          </div>
        ) : (
          <p className="text-sm text-ink-2">
            Want to keep a streak? <TextLink to="/routines">Set up a repeating cycle</TextLink>, or{' '}
            <TextLink to="/progression">pick a weekly target</TextLink>.
          </p>
        )}
      </div>
      {latest.length > 0 && (
        <ul className="mt-4 space-y-3 border-t border-line pt-4">
          {latest.map((a) => (
            <li key={a.id} className="flex items-center gap-3">
              <AchievementBadge achievement={a} className="size-9" />
              <span className="min-w-0">
                <span className="block truncate text-sm font-medium">{a.name}</span>
                <span className="block truncate text-sm text-ink-2">{a.description}</span>
              </span>
            </li>
          ))}
        </ul>
      )}
      {!latest.length && (
        <p className="mt-4 flex items-center gap-2 border-t border-line pt-4 text-sm text-ink-2">
          <Trophy className="size-4" aria-hidden />
          {ACHIEVEMENTS.length} achievements to unlock as you train
        </p>
      )}
    </Card>
  );
}

function FrequencyBars() {
  const { history, today } = useData();
  const weeks = bucketed(history, 'week', addDays(weekOf(today), -77), today);
  const max = Math.max(4, ...weeks.map((w) => w.workouts));
  return (
    <figure className="mt-5 border-t border-line pt-4">
      <figcaption className="mb-3 text-sm text-ink-2">Workouts per week, last 12 weeks</figcaption>
      <ul className="flex h-20 items-end gap-1">
        {weeks.map((w) => {
          const text = `Week of ${fmtShort(w.key)}: ${plural(w.workouts, 'workout')}`;
          return (
            <li
              key={w.key}
              tabIndex={0}
              aria-label={text}
              className="group relative flex h-full flex-1 items-end justify-center"
            >
              <span
                className={cx(
                  'w-full max-w-6 transition-opacity group-hover:opacity-80',
                  w.workouts ? 'rounded-t bg-chart' : 'bg-line',
                )}
                style={{ height: w.workouts ? `${(w.workouts / max) * 100}%` : 2 }}
              />
              <span
                role="presentation"
                className="pointer-events-none absolute bottom-full z-10 mb-1 hidden rounded-md border border-line bg-surface px-2 py-1 text-xs whitespace-nowrap shadow-pop group-hover:block group-focus:block"
              >
                {text}
              </span>
            </li>
          );
        })}
      </ul>
      <div className="mt-1.5 flex justify-between text-xs text-ink-3">
        <span>{fmtShort(weeks[0]!.key)}</span>
        <span>This week</span>
      </div>
    </figure>
  );
}
