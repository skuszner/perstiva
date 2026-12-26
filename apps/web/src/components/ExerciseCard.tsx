import { useRef, useState, type ReactNode } from 'react';
import { Check, ChevronDown, Flame, MoreHorizontal, Plus, Trash2, TrendingDown, Zap } from 'lucide-react';
import {
  LIMITS,
  SET_TYPES,
  completeSet,
  fromKg,
  newSet,
  previousSet,
  setRecords,
  suggestSet,
  toKg,
  type Bests,
  type Performance,
  type SetRecord,
  type SetType,
  type Unit,
  type WorkoutExercise,
  type WorkoutSet,
} from '@perstiva/core';
import { RECORD_LABEL, SET_TYPE_LABEL, fmtDay, fmtGain, fmtSet } from '../lib/format';
import { Button, Card, Dialog, IconButton, Menu, cx, type MenuItem } from '../ui';
import { NumberField } from '../ui/NumberField';
import { MuscleMap, MuscleThumb } from './MuscleMap';
import { RecordMoment } from './RecordMoment';

const TYPE_ICON: Record<SetType, ReactNode> = {
  normal: <Check />,
  warmup: <Flame />,
  drop: <TrendingDown />,
  failure: <Zap />,
};
/** Small phones get slimmer inputs, so last time's numbers still fit beside them. */
const COLUMNS =
  'grid grid-cols-[2rem_minmax(0,1fr)_4.25rem_3rem_2.75rem] items-center gap-1 min-[26rem]:grid-cols-[2.75rem_minmax(0,1fr)_4.75rem_4rem_2.75rem] min-[26rem]:gap-1.5';

interface Props {
  exercise: WorkoutExercise;
  unit: Unit;
  previous?: Performance;
  bests?: Bests;
  /** Changes are functions so quick successive edits each apply to the latest state. */
  onChange: (fn: (e: WorkoutExercise) => WorkoutExercise) => void;
  onSetDone?: (s: WorkoutSet) => void;
  onSetRemoved?: (s: WorkoutSet, index: number) => void;
  menu?: (MenuItem | null | false)[];
  title: ReactNode;
}

export function ExerciseCard({
  exercise: e,
  unit,
  previous,
  bests,
  onChange,
  onSetDone,
  onSetRemoved,
  menu,
  title,
}: Props) {
  const [notes, setNotes] = useState(e.notes !== '');
  const [showMuscles, setShowMuscles] = useState(false);
  const [announced, setAnnounced] = useState('');
  const allDone = e.sets.length > 0 && e.sets.every((s) => s.done);
  const changeSet = (id: string, fn: (s: WorkoutSet) => WorkoutSet) =>
    onChange((x) => ({ ...x, sets: x.sets.map((s) => (s.id === id ? fn(s) : s)) }));

  return (
    <Card aria-label={e.name} className="p-3 sm:p-4">
      <div className="mb-2 flex items-center gap-2 pl-1">
        <button
          type="button"
          aria-label={`Muscles worked by ${e.name}`}
          onClick={() => setShowMuscles(true)}
          className="-my-1 mr-1 shrink-0 rounded-lg transition-colors hover:bg-raised/60"
        >
          <MuscleThumb {...e} />
        </button>
        <div className="min-w-0 flex-1">
          <h2 className="truncate font-semibold">{title}</h2>
          <p className="text-sm text-ink-2">
            {e.repsMin
              ? `Target ${e.repsMin}${e.repsMax && e.repsMax !== e.repsMin ? `–${e.repsMax}` : ''} reps`
              : previous
                ? `Last done ${fmtDay(previous.localDate)}`
                : 'First time logging this'}
          </p>
        </div>
        {allDone && <Check className="size-5 text-accent-text" aria-label="All sets done" />}
        <Menu
          trigger={
            <IconButton label={`Options for ${e.name}`}>
              <MoreHorizontal className="size-5" />
            </IconButton>
          }
          items={[!notes && { label: 'Add a note', onSelect: () => setNotes(true) }, ...(menu ?? [])]}
        />
      </div>

      {notes && (
        <textarea
          aria-label={`Notes for ${e.name}`}
          defaultValue={e.notes}
          rows={1}
          maxLength={1000}
          placeholder="Grip, setup, how it felt…"
          onChange={(ev) => {
            const v = ev.target.value;
            onChange((x) => ({ ...x, notes: v }));
          }}
          className="mb-2 field-sizing-content field h-auto py-2.5"
        />
      )}

      <div className={cx(COLUMNS, 'px-1 pb-1 text-xs text-ink-3')} aria-hidden>
        <span className="text-center">Set</span>
        <span>Previous</span>
        <span className="text-center">{e.tracking === 'bodyweight' ? `+${unit}` : unit}</span>
        <span className="text-center">Reps</span>
        <span />
      </div>
      <ul className="space-y-1">
        {e.sets.map((s, i) => (
          <SetRow
            key={s.id}
            set={s}
            index={i}
            exercise={e}
            unit={unit}
            previous={previous}
            bests={bests}
            onRecord={(r) => setAnnounced(`New record. ${RECORD_LABEL[r.kind]}, ${fmtGain(r, unit)}`)}
            onChange={(fn) => changeSet(s.id, fn)}
            onDone={onSetDone}
            onRemove={() => {
              onChange((x) => ({ ...x, sets: x.sets.filter((y) => y.id !== s.id) }));
              onSetRemoved?.(s, i);
            }}
          />
        ))}
      </ul>
      <p className="sr-only" aria-live="polite">
        {announced}
      </p>
      <Button
        variant="ghost"
        className="mt-1 w-full"
        disabled={e.sets.length >= LIMITS.maxSets}
        onClick={() =>
          onChange((x) => ({
            ...x,
            sets: [
              ...x.sets,
              newSet({
                type: x.sets.at(-1)?.type === 'warmup' ? 'normal' : (x.sets.at(-1)?.type ?? 'normal'),
              }),
            ],
          }))
        }
      >
        <Plus className="size-4" />
        Add set
      </Button>
      <Dialog open={showMuscles} onClose={() => setShowMuscles(false)} title={e.name}>
        <MuscleMap {...e} className="pt-2" />
      </Dialog>
    </Card>
  );
}

interface RowProps {
  set: WorkoutSet;
  index: number;
  exercise: WorkoutExercise;
  unit: Unit;
  previous?: Performance;
  bests?: Bests;
  onRecord: (r: SetRecord) => void;
  onChange: (fn: (s: WorkoutSet) => WorkoutSet) => void;
  onDone?: (s: WorkoutSet) => void;
  onRemove: () => void;
}
function SetRow({
  set: s,
  index,
  exercise: e,
  unit,
  previous,
  bests,
  onRecord,
  onChange,
  onDone,
  onRemove,
}: RowProps) {
  const weightRef = useRef<HTMLInputElement>(null);
  const repsRef = useRef<HTMLInputElement>(null);
  const [missing, setMissing] = useState(false);
  // Only a tick made here animates, not sets that were already done when the page opened.
  const [ticked, setTicked] = useState(false);
  const [moment, setMoment] = useState<SetRecord | null>(null);
  const [record] = setRecords(bests, s);
  const hint = suggestSet(e, index, previous);
  const last = previousSet(e.sets, index, previous);
  const number = e.sets.slice(0, index + 1).filter((x) => x.type !== 'warmup').length;
  const name = s.type === 'warmup' ? 'Warm-up' : `Set ${number}`;

  const toggle = () => {
    if (s.done) {
      setMoment(null);
      onChange((x) => ({ ...x, done: false, doneAt: null }));
      return;
    }
    const done = completeSet(s, hint, e.tracking);
    if (!done) {
      setMissing(true);
      (s.weightKg === null && hint.weightKg === null && e.tracking === 'weight'
        ? weightRef
        : repsRef
      ).current?.focus();
      return;
    }
    setMissing(false);
    setTicked(true);
    onChange((x) => completeSet(x, hint, e.tracking) ?? x);
    onDone?.(done);
    // Matching a record set earlier in this workout keeps its badge, but isn't a second record.
    const earlier = e.sets.filter((x) => x.id !== s.id).flatMap((x) => setRecords(bests, x));
    const beaten = setRecords(bests, done).find(
      (r) =>
        !earlier.some(
          (x) => x.kind === r.kind && x.value >= r.value && (r.kind !== 'reps' || x.weightKg! >= r.weightKg!),
        ),
    );
    if (beaten) {
      setMoment(beaten);
      onRecord(beaten);
    }
  };
  // Clearing the reps of a ticked set unticks it: a set without reps isn't done.
  const setReps = (reps: number | null) =>
    onChange((x) => ({ ...x, reps, ...(!reps && { done: false, doneAt: null }) }));
  const inputClass = (empty: boolean) =>
    cx(
      'h-11 w-full rounded-lg border text-center text-[17px] font-medium transition-colors outline-none placeholder:font-normal placeholder:text-ink-3 focus:border-accent',
      s.done ? 'border-transparent bg-transparent' : 'border-line bg-bg',
      missing && empty && 'border-danger',
    );

  return (
    <li
      className={cx(COLUMNS, 'relative rounded-lg px-1 py-0.5 transition-colors', s.done && 'bg-accent-soft')}
    >
      {moment && s.done && <RecordMoment record={moment} unit={unit} onEnd={() => setMoment(null)} />}
      <Menu
        align="start"
        label={name}
        trigger={
          <button
            type="button"
            aria-label={`${name}: ${SET_TYPE_LABEL[s.type]}. Change type or remove`}
            className={cx(
              'flex h-9 items-center justify-center gap-0.5 rounded-lg border border-line text-sm font-semibold transition-colors hover:bg-raised [&>svg:first-child:not(:last-child)]:size-4',
              s.type === 'normal' ? 'text-ink-2' : 'text-brass',
            )}
          >
            {s.type === 'normal' ? number : TYPE_ICON[s.type]}
            <ChevronDown className="size-3 shrink-0" aria-hidden />
          </button>
        }
        items={[
          ...SET_TYPES.map((type) => ({
            label: SET_TYPE_LABEL[type],
            icon: TYPE_ICON[type],
            checked: s.type === type,
            onSelect: () => onChange((x) => ({ ...x, type })),
          })),
          { label: 'Remove set', icon: <Trash2 />, danger: true, onSelect: onRemove },
        ]}
      />
      <span className="text-sm leading-tight text-ink-2 tabular-nums">
        {record ? (
          <>
            <span className="inline-block rounded bg-brass-soft px-1.5 text-xs/5 font-semibold text-brass">
              Record
            </span>
            <span className="block text-xs whitespace-nowrap text-brass">
              {fmtGain(record, unit)}
              {record.kind === 'reps' ? ' reps' : record.kind === 'e1rm' ? ' 1RM' : ''}
            </span>
          </>
        ) : last ? (
          fmtSet(last, unit, e.tracking === 'bodyweight').replace('× ', '×\u00a0')
        ) : (
          '–'
        )}
      </span>
      <NumberField
        ref={weightRef}
        aria-label={`${name} weight in ${unit}`}
        decimals={2}
        max={fromKg(LIMITS.maxWeightKg, unit)}
        value={s.weightKg === null ? null : fromKg(s.weightKg, unit)}
        placeholder={
          hint.weightKg ? String(fromKg(hint.weightKg, unit)) : e.tracking === 'bodyweight' ? '0' : '–'
        }
        className={inputClass(s.weightKg === null)}
        onChange={(v) =>
          onChange((x) => ({
            ...x,
            weightKg: v === null ? null : toKg(v, unit),
            ...(v === null && e.tracking === 'weight' && { done: false, doneAt: null }),
          }))
        }
      />
      <NumberField
        ref={repsRef}
        aria-label={`${name} reps`}
        max={LIMITS.maxReps}
        value={s.reps}
        placeholder={hint.reps ? String(hint.reps) : '–'}
        className={inputClass(s.reps === null)}
        onChange={setReps}
      />
      <button
        type="button"
        role="checkbox"
        aria-checked={s.done}
        aria-label={`${name} done`}
        onClick={toggle}
        className={cx(
          'grid size-11 place-items-center rounded-lg border transition-[background-color,transform] active:scale-90',
          s.done
            ? 'border-accent bg-accent text-accent-ink'
            : 'border-line bg-raised text-ink-3 hover:text-ink',
        )}
      >
        <Check className={cx('size-5', s.done && ticked && 'animate-tick')} strokeWidth={2.5} />
      </button>
    </li>
  );
}
