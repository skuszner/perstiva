import { useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import {
  addDays,
  monthOf,
  musclesWorked,
  weekdayOf,
  workingSets,
  type MusclesWorked,
  type Workout,
} from '@perstiva/core';
import { useData } from '../lib/data';
import { fmtDay, fmtMonth, fmtTime, plural } from '../lib/format';
import { usePlan } from '../lib/plan';
import { Button, IconButton, TextLink, cx } from '../ui';
import { DayFigure, DayMap, MuscleList } from './MuscleMap';

const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const shift = (month: string, by: 1 | -1) => monthOf(addDays(`${month}-01`, by === 1 ? 31 : -1));

/** A month at a glance: the muscles trained on past days and the plan for coming ones. Tap a trained day for detail. */
export function MonthCalendar() {
  const { history, today } = useData();
  const plan = usePlan();
  const thisMonth = monthOf(today);
  const [month, setMonth] = useState(thisMonth);
  const [picked, setPicked] = useState<string | null>(null);

  const byDay = useMemo(() => {
    const m = new Map<string, Workout[]>();
    for (const w of history)
      if (monthOf(w.localDate) === month) m.set(w.localDate, [...(m.get(w.localDate) ?? []), w]);
    return new Map([...m].map(([day, workouts]) => [day, { workouts, worked: musclesWorked(workouts) }]));
  }, [history, month]);
  const first = `${month}-01`;
  const days: string[] = [];
  for (let d = first; monthOf(d) === month; d = addDays(d, 1)) days.push(d);

  const selected = picked && byDay.has(picked) ? picked : [...byDay.keys()].sort().at(-1);
  const detail = selected ? byDay.get(selected) : undefined;
  const oldest = history.at(-1)?.localDate ?? today;

  return (
    <>
      <div className="-mt-1.5 mb-2 flex items-center">
        <div className="min-w-0 flex-1">
          <h2 className="font-semibold" aria-live="polite">
            {fmtMonth(month, true)}
          </h2>
          <p className="text-sm text-ink-2">{plural(byDay.size, 'training day')}</p>
        </div>
        {month !== thisMonth && (
          <Button size="sm" variant="ghost" onClick={() => setMonth(thisMonth)}>
            Today
          </Button>
        )}
        <IconButton
          label="Previous month"
          disabled={month <= monthOf(oldest)}
          onClick={() => setMonth(shift(month, -1))}
        >
          <ChevronLeft className="size-5" />
        </IconButton>
        {/* One month ahead is as far as a plan that adapts to you can sensibly be drawn. */}
        <IconButton label="Next month" disabled={month > thisMonth} onClick={() => setMonth(shift(month, 1))}>
          <ChevronRight className="size-5" />
        </IconButton>
      </div>
      <div aria-hidden className="mb-1 grid grid-cols-7 gap-1 text-center text-xs text-ink-3">
        {DAYS.map((d) => (
          <span key={d}>{d}</span>
        ))}
      </div>
      <ol className="grid grid-cols-7 gap-1">
        {days.map((day) => {
          const done = byDay.get(day);
          const planned = done ? [] : plan.on(day);
          const isToday = day === today;
          const date = (
            <span
              aria-hidden
              className={cx(
                'text-xs leading-4 tabular-nums',
                isToday && 'rounded-full bg-ink px-1.5 font-semibold text-bg',
              )}
            >
              {Number(day.slice(8))}
            </span>
          );
          const cell =
            'flex h-15 w-full flex-col items-center overflow-hidden rounded-lg border-2 pt-0.5 sm:h-17';
          return (
            <li
              key={day}
              aria-current={isToday ? 'date' : undefined}
              className="min-w-0"
              style={day === first ? { gridColumnStart: weekdayOf(day) + 1 } : undefined}
            >
              {done ? (
                <button
                  type="button"
                  aria-pressed={selected === day}
                  onClick={() => setPicked(day)}
                  aria-label={`${fmtDay(day)}: ${done.worked.main.map((m) => m.muscle).join(', ') || 'trained'}`}
                  className={cx(
                    cell,
                    'bg-accent-soft transition-colors',
                    selected === day ? 'border-accent' : 'border-transparent hover:border-accent/40',
                  )}
                >
                  {date}
                  <DayFigure worked={done.worked} className="min-h-0 w-full flex-1" />
                </button>
              ) : (
                <div
                  className={cx(
                    cell,
                    planned !== 'rest' && planned.length ? 'border-accent/40' : 'border-transparent',
                    day < today ? 'text-ink-3' : 'text-ink-2',
                  )}
                >
                  {date}
                  <span className="sr-only">
                    {fmtDay(day)}:{' '}
                    {planned === 'rest'
                      ? 'rest day'
                      : planned.length
                        ? `${planned.map((r) => r.name).join(', ')} planned`
                        : day < today
                          ? 'no training'
                          : 'nothing planned'}
                  </span>
                  {planned.length > 0 && (
                    <span
                      aria-hidden
                      className={cx(
                        'my-auto line-clamp-2 w-full px-0.5 text-center text-[11px] leading-3.5 break-words hyphens-auto sm:text-xs sm:leading-4',
                        planned === 'rest' ? 'text-ink-3' : 'font-medium text-ink',
                      )}
                    >
                      {planned === 'rest' ? 'Rest' : planned.map((r) => r.name).join(', ')}
                    </span>
                  )}
                </div>
              )}
            </li>
          );
        })}
      </ol>
      {selected && detail && <DayDetail key={selected} day={selected} {...detail} />}
    </>
  );
}

function DayDetail({ day, workouts, worked }: { day: string; workouts: Workout[]; worked: MusclesWorked }) {
  const { today } = useData();
  return (
    <div className="mt-4 flex animate-fade items-center gap-4 border-t border-line pt-4 sm:gap-8">
      <DayMap worked={worked} />
      <div className="min-w-0 flex-1 text-sm">
        <p className="text-ink-2">{fmtDay(day, today)}</p>
        <ul>
          {[...workouts].reverse().map((w) => (
            <li key={w.id} className="truncate">
              <TextLink to={`/history/${w.id}`} className="text-base font-semibold text-ink">
                {w.name}
              </TextLink>
              {/* Sessions from the same routine share a name, so say which is which. */}
              {workouts.length > 1 && (
                <span className="block text-ink-2 tabular-nums">
                  {fmtTime(w.startedAt)} · {plural(workingSets(w), 'set')}
                </span>
              )}
            </li>
          ))}
        </ul>
        <div className="mt-2">
          <MuscleList worked={worked} />
        </div>
      </div>
    </div>
  );
}
