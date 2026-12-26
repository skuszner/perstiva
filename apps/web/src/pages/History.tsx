import { useDeferredValue, useMemo, useState } from 'react';
import { History as HistoryIcon, Plus, Search } from 'lucide-react';
import { MUSCLES, addDays, type Muscle, type Workout } from '@perstiva/core';
import { countByWorkout, improvements, useData } from '../lib/data';
import { cap, fmtMonth } from '../lib/format';
import { WorkoutRow } from '../components/WorkoutCard';
import { Button, ButtonLink, Card, Empty, Input, PageHeader, Select } from '../ui';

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
              <>
                <ButtonLink to="/" variant="primary">
                  Start a workout
                </ButtonLink>
                <ButtonLink to="/history/new">Log a past workout</ButtonLink>
              </>
            }
          >
            Every session you finish is kept here exactly as you logged it.
          </Empty>
        </Card>
      </>
    );
  return (
    <>
      <PageHeader title="History">
        <ButtonLink to="/history/new">
          <Plus className="size-4" />
          Log a past workout
        </ButtonLink>
      </PageHeader>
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
