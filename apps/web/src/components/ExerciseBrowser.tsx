import { useDeferredValue, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Search } from 'lucide-react';
import { EQUIPMENT, MUSCLES, type Equipment, type Exercise, type Muscle } from '@perstiva/core';
import { cap } from '../lib/format';
import { useData } from '../lib/data';
import { Button, cx, Dialog, Input, Select } from '../ui';
import { MuscleThumb } from './MuscleMap';
import { Chip, ExerciseForm } from './ExerciseForm';

const tokens = (s: string) =>
  s
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim()
    .split(' ')
    .filter(Boolean);

/** Search plus filters. Every typed word must start a word in the name, muscle or equipment. */
export function useExerciseSearch(chosen?: [Muscle | null, (m: Muscle | null) => void]) {
  const { exercises, customIds, previous } = useData();
  const [query, setQuery] = useState('');
  const own = useState<Muscle | null>(null);
  const [muscle, setMuscle] = chosen ?? own;
  const chips = useRef<HTMLDivElement>(null);
  // Picked somewhere else, its chip may be scrolled out of sight.
  useEffect(() => {
    const row = chips.current;
    const chip = muscle && row?.querySelector<HTMLElement>(`[data-chip=${muscle}]`);
    if (!row || !chip) return;
    const [a, b] = [row.getBoundingClientRect(), chip.getBoundingClientRect()];
    if (b.left < a.left || b.right > a.right)
      row.scrollBy({ left: b.left + b.width / 2 - a.left - a.width / 2, behavior: 'smooth' });
  }, [muscle]);
  const [equipment, setEquipment] = useState<Equipment | null>(null);
  const [mine, setMine] = useState(false);
  const q = useDeferredValue(query);
  const index = useMemo(
    () =>
      exercises.map((e) => ({
        e,
        words: tokens(`${e.name} ${e.name.replace(/[-\s]/g, '')} ${e.muscle} ${e.equipment}`),
      })),
    [exercises],
  );
  const results = useMemo(() => {
    const want = tokens(q);
    return (
      index
        .filter(
          ({ e, words }) =>
            (!muscle || e.muscle === muscle || e.secondary.includes(muscle)) &&
            (!equipment || e.equipment === equipment) &&
            (!mine || customIds.has(e.id)) &&
            want.every((t) => words.some((w) => w.startsWith(t))),
        )
        .map(({ e }) => e)
        // Primary matches first, then lifts this person has actually done.
        .sort(
          (a, b) =>
            Number(b.muscle === muscle) - Number(a.muscle === muscle) ||
            Number(previous.has(b.id)) - Number(previous.has(a.id)),
        )
    );
  }, [index, q, muscle, equipment, mine, customIds, previous]);

  const controls = (
    <div className="space-y-3">
      <div className="flex gap-2">
        <label className="relative flex-1">
          <span className="sr-only">Search exercises</span>
          <Search className="pointer-events-none absolute top-3.5 left-3 size-4 text-ink-3" aria-hidden />
          <Input
            type="search"
            placeholder="Search exercises"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            className="pl-9"
          />
        </label>
        <Select
          aria-label="Equipment"
          className={cx('w-36', !equipment && 'text-ink-3')}
          value={equipment ?? ''}
          onChange={(e) => setEquipment((e.target.value || null) as Equipment | null)}
        >
          {/* A placeholder until something is picked, then the way to clear it. */}
          {equipment ? (
            <option value="" className="text-ink">
              Any equipment
            </option>
          ) : (
            <option value="" disabled hidden>
              Equipment
            </option>
          )}
          {EQUIPMENT.map((x) => (
            <option key={x} value={x} className="text-ink">
              {cap(x)}
            </option>
          ))}
        </Select>
      </div>
      <div
        ref={chips}
        className="-mx-4 flex [scrollbar-width:none] gap-1.5 overflow-x-auto px-4 pb-1 sm:mx-0 sm:flex-wrap sm:px-0"
      >
        {customIds.size > 0 && (
          <Chip on={mine} onClick={() => setMine(!mine)}>
            My exercises
          </Chip>
        )}
        {MUSCLES.map((m) => (
          <span key={m} data-chip={m}>
            <Chip on={muscle === m} onClick={() => setMuscle(muscle === m ? null : m)}>
              {cap(m)}
            </Chip>
          </span>
        ))}
      </div>
    </div>
  );
  return {
    query,
    results,
    controls,
    reset: () => {
      setQuery('');
      setMuscle(null);
      setEquipment(null);
      setMine(false);
    },
  };
}

export const ExerciseMeta = ({ e }: { e: Exercise }) => (
  <>
    {cap(e.muscle)} · {cap(e.equipment)}
  </>
);

export function ExercisePicker({
  onClose,
  onPick,
  title = 'Add exercises',
  single,
}: {
  onClose: () => void;
  onPick: (e: Exercise[]) => void;
  title?: string;
  single?: boolean;
}) {
  const { customIds } = useData();
  const { query, results, controls } = useExerciseSearch();
  const [picked, setPicked] = useState<Exercise[]>([]);
  const [creating, setCreating] = useState(false);
  const done = (list: Exercise[]) => {
    onPick(list);
    onClose();
  };
  const toggle = (e: Exercise) =>
    single
      ? done([e])
      : setPicked((p) => (p.some((x) => x.id === e.id) ? p.filter((x) => x.id !== e.id) : [...p, e]));

  if (creating)
    return (
      <ExerciseForm
        initialName={query.trim()}
        onClose={() => setCreating(false)}
        onSaved={(e) => (single ? done([e]) : setPicked((p) => [...p, e]))}
      />
    );
  let empty: ReactNode = null;
  if (!results.length)
    empty = (
      <p className="py-6 text-center text-sm text-ink-2">
        Nothing matches. Try another word, or create it below.
      </p>
    );
  return (
    <Dialog
      open
      tall
      onClose={onClose}
      title={title}
      footer={
        single ? undefined : (
          <Button variant="primary" className="w-full" disabled={!picked.length} onClick={() => done(picked)}>
            {picked.length
              ? `Add ${picked.length} ${picked.length === 1 ? 'exercise' : 'exercises'}`
              : 'Choose exercises to add'}
          </Button>
        )
      }
    >
      <div className="sticky top-0 z-10 -mx-5 bg-surface px-5 pb-2">{controls}</div>
      {empty}
      <ul>
        {results.map((e) => {
          const n = picked.findIndex((x) => x.id === e.id);
          return (
            <li key={e.id}>
              <button
                type="button"
                aria-pressed={single ? undefined : n >= 0}
                onClick={() => toggle(e)}
                className="-mx-2 flex w-[calc(100%+1rem)] items-center gap-3 rounded-lg px-2 py-1.5 text-left hover:bg-raised/60"
              >
                <MuscleThumb {...e} />
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-medium">{e.name}</span>
                  <span className="block text-sm text-ink-2">
                    <ExerciseMeta e={e} />
                    {customIds.has(e.id) && ' · Yours'}
                  </span>
                </span>
                {!single && (
                  <span
                    aria-hidden
                    className={`grid size-6 place-items-center rounded-full border text-xs font-semibold ${n >= 0 ? 'border-accent bg-accent text-accent-ink' : 'border-line'}`}
                  >
                    {n >= 0 && n + 1}
                  </span>
                )}
              </button>
            </li>
          );
        })}
      </ul>
      <Button variant="ghost" className="mt-2 w-full" onClick={() => setCreating(true)}>
        Create {query.trim() ? `“${query.trim()}”` : 'a custom exercise'}
      </Button>
    </Dialog>
  );
}
